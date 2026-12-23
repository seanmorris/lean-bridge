/**
 * Verify downloaded packages without importing build engines or publication adapters.
 *
 * @file
 */

import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { diagnostic } from "./contract.mjs";
import { verifyComponentPackageReceipt } from "../release/component-package-receipt.mjs";
import { verifyReleaseArchive } from "../release/release-archive-verifier.mjs";
import {
	builderIdentityName, packageSetReceiptKind, readBuilderIdentityClaim, readReceiptBytes, verifyPackageSetReceipt
} from "../release/package-set-receipt.mjs";

/**
 * Report what the handoff's builder record claims. The claim never changes whether the
 * archives verified, and it is never trusted: only the publication gate's own isolated
 * runs establish how packages were built.
 *
 * @param inputs - Verification inputs with the receipt path and signal.
 * @param verified - The package-set verification result, with the receipt's hash.
 */
const builderClaim = async (inputs, verified) => {
	const receiptBytes = await readReceiptBytes(inputs.receiptPath, inputs.signal);
	if(createHash("sha256").update(receiptBytes).digest("hex") !== verified.receiptSha256)
		throw Object.assign(new Error("Package-set receipt changed while verifying"), { code: "invalid-package-set-receipt" });
	const { identity, ...claim } = await readBuilderIdentityClaim({
		identityPath: join(dirname(inputs.receiptPath), builderIdentityName)
		, receiptBytes
		, receipt: JSON.parse(receiptBytes.toString("utf8"))
		, signal: inputs.signal
	});
	if(!identity) return Object.freeze(claim);
	return Object.freeze({ ...claim, routes: identity.routes, definition: identity.definition, toolchain: identity.toolchain });
};

const verifyUnsigned = async inputs => {
	const receipt = JSON.parse((await readReceiptBytes(inputs.receiptPath, inputs.signal)).toString("utf8"));
	if(receipt.kind === packageSetReceiptKind)
	{
		const verified = await verifyPackageSetReceipt(inputs);
		// A handoff without a builder record reports no claim, so its result is exactly what it was
		// before builder records existed. The human summary still says the builder is unknown.
		const builder = await builderClaim(inputs, verified);
		return { ...verified, verificationType: "local-package-set", ...builder.status === "absent" ? {} : { builder } };
	}
	return verifyComponentPackageReceipt(inputs);
};

/**
 * Reuse the same validators as the portable handoff scripts.
 *
 * @param root0 - Verification dependencies, overridable for isolated CLI tests.
 * @param root0.verifyLocal - Unsigned local receipt and archive validator.
 * @param root0.verifySigned - Signed archive and trusted policy validator.
 */
export const createVerificationHandler = ({
	verifyLocal = verifyUnsigned
	, verifySigned = verifyReleaseArchive
} = {}) => async (request, { signal } = {}) => {
	const { verificationType, ...inputs } = request.verification;
	const authenticated = verificationType === "signed-archive";
	signal?.throwIfAborted();
	try
	{
		const checked = await (authenticated ? verifySigned(inputs) : verifyLocal({ ...inputs, signal }));
		signal?.throwIfAborted();
		// A malformed or mismatched builder record leaves the archives verified, but must not pass unnoticed.
		const builderStatus = checked.builder?.status;
		return {
			status: "ok"
			, result: Object.freeze({ ...checked, verificationType: checked.verificationType ?? verificationType, authenticated })
			, ...["invalid", "conflicting"].includes(builderStatus) ? { diagnostics: [diagnostic({
				code: `builder-identity-${builderStatus}`
				, severity: "warning"
				, message: `builder-identity.json is ${builderStatus}: ${checked.builder.diagnostics.join("; ")}`
				, path: join(dirname(inputs.receiptPath), builderIdentityName)
				, hint: "The archives match the receipt, but nothing is known about how they were built. Rebuild the handoff, or ask its author for the original builder-identity.json."
			})] } : {}
		};
	}
	catch(error)
	{
		signal?.throwIfAborted();
		if(error?.name === "AbortError" || error?.code === "cli-cancelled") throw error;
		return {
			status: "failed", result: null
			, diagnostics: [diagnostic({
				code: error.code ?? `${verificationType}-verification-failed`
				, message: error.message ?? String(error)
				, path: inputs.receiptPath
				, hint: authenticated
					? "Keep the original archive, receipt and hash sidecar. Check the expected coordinate, subject and independently trusted policy hash."
					: "Use the original local receipt and its named archives. Package-set receipts also require their .json.sha256 sidecar. Signed releases require all signed verification options."
			})]
		};
	}
};

export const verificationHandler = createVerificationHandler();

/** @file Replay one isolated build pair per handoff, including shared JVM and npm packages. */
import { join } from "node:path";
import { packageSetReceiptName } from "../../../src/release/package-set-receipt.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";
import { verifyPackageGate } from "./package-gate.mjs";

/**
 * Locate the package files within a target's release directory.
 *
 * @param root - Directory containing the ordinary and reviewed builds.
 * @param target - Single package ecosystem.
 * @param route - Authoring route.
 * @param name - Fixture name.
 */
export function gateHandoff(root, target, route, name)
{
	const release = join(root, route, name, "release");
	return target === "npm" ? join(release, "packages/npm") : release;
}

const readGate = async options => {
	if(options.target !== "npm") return verifyPackageGate(options);
	const { identity, artifacts } = await verifyNpmGate(options);
	return {
		...identity
		, receiptSha256: artifacts.get("packages/npm/" + packageSetReceiptName)
		, checkedSha256: artifacts.get("packages/npm/component/package/checked.d.ts")
	};
};

/**
 * Cache only small identities, never archives. A failed build must also
 * fail every profile that shares it without stopping unrelated checks.
 *
 * @param locate - Resolve the directory for a single target.
 * @param revision - Exact bridge commit used to produce the fixtures.
 */
export function clientGates(locate, revision)
{
	const gates = new Map();
	return (target, route, name) => {
		const key = [target, route, name].join("/");
		if(!gates.has(key))
			gates.set(key, readGate({ root: locate(target), target, revision, route, name }));
		return gates.get(key);
	};
}

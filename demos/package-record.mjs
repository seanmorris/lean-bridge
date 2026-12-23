/** @file Cross-check gallery input, npm handoff, and published bundle identities. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import {
	builderIdentityName, packageSetReceiptName, readBuilderIdentityClaim,
	readVerifiedPackageSetReceipt, validateBuilderIdentity, validatePackageSetReceipt
} from "../src/release/package-set-receipt.mjs";

/**
 * Restrict each demo to its own name during the scope migration.
 *
 * @param slug - Manifest directory.
 * @param config - Author export settings.
 */
export function galleryName(slug, config)
{
	const name = config.targets.npm.name;
	assert.match(slug, /^lean-[a-z0-9-]+$/u);
	assert.ok(["@lean-gallery", "@lean-bridge"].some(scope => name === scope + "/" + slug.slice(5)), name);
	return name;
}

/**
 * Reconstruct the single-target build receipt by prefixing npm artifact paths.
 *
 * @param npm - Verified npm receipt.
 */
function combinedReceipt(npm)
{
	const combined = structuredClone(npm);
	for(const pkg of combined.packages)
		for(const artifact of pkg.artifacts) artifact.path = "packages/npm/" + artifact.path;
	return combined;
}

/**
 * Check the package name and bind both receipts to the expected build route.
 *
 * @param slug - Manifest directory.
 * @param config - Author export settings.
 * @param info - Browser package record.
 * @param requireIsolated - Reject host and pre-tracking records.
 */
export function checkGalleryRecord(slug, config, info, requireIsolated = false)
{
	const name = galleryName(slug, config);
	assert.equal(info.name, name, slug);
	assert.match(info.receipt, /^[a-f0-9]{64}$/u);
	// Records from before builder tracking are only usable for the existing site.
	if(!requireIsolated && !Object.hasOwn(info, "builderIdentity") && !Object.hasOwn(info, "npmReceipt")) return;
	const { builderIdentity: builder, npmReceipt: npm } = info;
	assert.ok(builder && npm, slug + " needs a builder identity and npm receipt");
	validateBuilderIdentity(builder);
	validatePackageSetReceipt(npm);
	assert.equal(npm.component.name, slug.slice(5));
	assert.deepEqual(npm.packages.map(p => p.name).sort(), [name, "@lean-bridge/runtime"].sort());
	assert.equal(npm.packages.find(p => p.role === "component")?.name, name);
	assert.equal(npm.packages.find(p => p.role === "component").version, config.targets.npm.version);
	assert.equal(sha256(canonicalJson(npm)), info.receipt, slug + " npm receipt");
	assert.equal(builder.packageSetReceipt.sha256, sha256(canonicalJson(combinedReceipt(npm))), slug + " build receipt");
	assert.equal(builder.source.treeSha256, npm.source.treeSha256);
	assert.deepEqual(builder.targets, ["npm"]);
	const owned = Boolean(config.ownedAggregates);
	assert.deepEqual(builder.routes, [owned ? "owned-npm" : "npm-effects"]);
	if(requireIsolated) assert.equal(builder.mode, "isolated", slug + " requires Docker or Nix");
	if(builder.mode === "isolated")
		assert.deepEqual(builder.definition.outputs, [owned ? "component-build-engine" : "npm-effects-build-engine"]);
}

/**
 * Keep a receipt-bound builder claim, not an independent attestation.
 *
 * @param release - Root of a single-target release.
 * @param npmReceipt - Verified npm package-set receipt.
 */
export async function galleryProvenance(release, npmReceipt)
{
	const receiptPath = join(release, packageSetReceiptName);
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
	assert.deepEqual(receipt, combinedReceipt(npmReceipt), "Gallery handoff differs from the build receipt");
	const receiptBytes = await readFile(receiptPath);
	assert.equal(sha256(receiptBytes), result.receiptSha256);
	const claim = await readBuilderIdentityClaim({
		identityPath: join(release, builderIdentityName), receiptBytes, receipt
	});
	assert.equal(claim.status, "valid", "Gallery builder identity: " + claim.status);
	return { builderIdentity: claim.identity, npmReceipt };
}

/**
 * Select exactly one content-addressed loader and Wasm binary for publication.
 *
 * @param info - Browser package record.
 */
export function sharedRuntimeFiles(info)
{
	const paths = Object.keys(info.digests).filter(file => file.startsWith("shared/")).sort();
	assert.equal(paths.length, 2);
	for(const ext of ["mjs", "wasm"])
		assert.ok(paths.some(file => /^shared\/gallery-[\w-]+\.(mjs|wasm)$/u.test(file) && file.endsWith("." + ext)));
	return paths;
}

/**
 * Hash inputs from the project and outputs from the staged site.
 *
 * @param source - Repository demos directory.
 * @param published - Staged asset root or the demos directory before staging.
 * @param slug - Manifest directory.
 * @param options - Verification policy.
 * @param options.requireIsolated - Require isolated builder records.
 */
export async function verifyGalleryFiles(source, published, slug, { requireIsolated = false } = {})
{
	const read = file => readFile(join(source, slug, file), "utf8");
	const config = JSON.parse(await read("lean-bridge.exports.json"));
	const info = JSON.parse(await readFile(join(published, slug, "runtime/package-info.json"), "utf8"));
	checkGalleryRecord(slug, config, info, requireIsolated);
	assert.ok((await read("example.mjs")).includes('from "' + info.name + '"'), slug + " example");
	const inputs = ["lakefile.toml", "lean-toolchain", "lean-bridge.exports.json"];
	for(const name of config.modules)
	{
		assert.match(name, /^[A-Za-z][A-Za-z0-9_]*$/u);
		inputs.push(name + ".lean");
	}
	const runtime = slug + "/runtime/" + slug;
	const shared = sharedRuntimeFiles(info);
	const outputs = [runtime + ".mjs", runtime + ".wasm", ...shared];
	for(const file of inputs)
		assert.equal(sha256(await readFile(join(source, slug, file))), info.digests[slug + "/" + file], slug + "/" + file);
	for(const file of outputs)
		assert.equal(sha256(await readFile(join(published, file))), info.digests[file], file);
	return { config, info, shared };
}

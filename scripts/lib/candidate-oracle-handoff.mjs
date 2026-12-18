/** @file Observe successful canonical builds before the original oracle harness removes its second copy. */
import assert from "node:assert/strict";
import { constants,createReadStream } from "node:fs";
import { copyFile,link,mkdir,mkdtemp,readFile,rm,stat,writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { basename,dirname,join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt,validatePackageSetReceipt } from "../../src/release/package-set-receipt.mjs";

export const oracleProfiles = ["c","cpp","python","ruby"];
export const oracleTargets = ["c","cpp","pypi","rubygems"];
export const componentOracleTargets = ["php-native","wit-wasi"];
export const oracleLibraries = ["shop","telemetry"];
export const oracleRoutes = ["ordinary-source","reviewed-ir"];

/**
 * Hash an original archive incrementally.
 *
 * @param file - Regular archive whose original bytes must be checked without buffering it.
 */
export async function archiveDigest(file)
{
	const hash = createHash("sha256"); for await(const block of createReadStream(file)) hash.update(block);
	return hash.digest("hex");
}

/**
 * Reconstruct a handoff using the signed-off original receipt's filenames.
 * Validate every relative path before linking. Hash the real bytes with the public
 * consumer verifier, not the collector’s comparison record.
 *
 * @param extracted - Authenticated archive root on one filesystem.
 * @param pass - Retained original receipt directory.
 * @param targets - Closed target set for this independently replayed lane.
 */
export async function replayOraclePackageSet(extracted,pass,targets=oracleTargets)
{
	const receiptPath=join(pass,"package-set-receipt.json"), doc=JSON.parse(await readFile(receiptPath));
	assert.ok(targets===oracleTargets || targets===componentOracleTargets);
	validatePackageSetReceipt(doc); assert.deepEqual(doc.packages.map(p=>p.target).sort(),targets);
	assert.equal(doc.profiles.length,1);
	const artifactRoot=await mkdtemp(join(extracted,".restore-"));
	try
	{
		for(const p of doc.packages)
		{
			assert.equal(p.role,"component"); assert.equal(p.artifacts.length,1);
			assert.equal(p.profile,doc.profiles[0].id); assert.equal(p.runtimeIdentity,doc.profiles[0].runtimeIdentity);
			const [a]=p.artifacts, target=join(artifactRoot,a.path);
			await mkdir(dirname(target),{recursive: true}); await link(join(extracted,"blobs",a.sha256),target);
		}
		return await readVerifiedPackageSetReceipt({receiptPath,artifactRoot});
	}
	finally
	{ await rm(artifactRoot,{recursive: true,force: true}); }
}

/**
 * Verify the actual package set, then retain a content-addressed original. Repeated
 * builds still have independent, byte-verified receipts and source archives on input.
 *
 * @param built - Actual candidate build result; returned unchanged by the observer.
 * @param project - Actual project path used for this build.
 * @param output - Private retention root for all four source/route test cases.
 * @param library - Pinned corpus library.
 * @param route - Author route.
 * @param targets - Closed target set requested from the original producer.
 */
export async function retainOracleBuild(built,project,output,library,route,targets=oracleTargets)
{
	assert.ok(oracleLibraries.includes(library) && oracleRoutes.includes(route));
	const pass = basename(built.output); assert.ok(["release-0","release-1"].includes(pass));
	const receiptPath = join(built.output,"package-set-receipt.json");
	const {result,receipt} = await readVerifiedPackageSetReceipt({receiptPath});
	assert.ok(targets===oracleTargets || targets===componentOracleTargets);
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),targets);
	assert.equal(receipt.profiles.length,1);
	const [profile] = receipt.profiles; assert.equal(profile.bindingIrSha256,built.bindingIrSha256);
	assert.ok(receipt.packages.every(p=>p.profile===profile.id && p.runtimeIdentity===profile.runtimeIdentity));
	const dst = join(output,library,route,pass); await mkdir(dst,{recursive: true});
	const blobs = join(output,"blobs"); await mkdir(blobs,{recursive: true});
	for(const p of receipt.packages)
	{
		assert.equal(p.role,"component"); assert.equal(p.artifacts.length,1);
		const [a] = p.artifacts, source = join(built.output,a.path), target = join(blobs,a.sha256);
		try
		{ await copyFile(source,target,constants.COPYFILE_EXCL); }
		catch(error)
		{ if(error.code!=="EEXIST") throw error; }
		assert.equal((await stat(target)).size,a.bytes); assert.equal(await archiveDigest(target),a.sha256);
	}
	for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])
		await copyFile(join(built.output,f),join(dst,f),constants.COPYFILE_EXCL);
	const model = await readFile(join(built.output,"native/component/model.json"));
	await writeFile(join(dst,"model.json"),model,{flag: "wx"});
	const m = JSON.parse(model); assert.equal(m.bindingIrSha256,built.bindingIrSha256);
	assert.equal(m.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
	assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
	const config = await readFile(join(project,"lean-bridge.exports.json"));
	assert.deepEqual(Object.keys(JSON.parse(config).targets).sort(),targets);
	await writeFile(join(dst,"lean-bridge.exports.json"),config,{flag: "wx"});
	if(route==="reviewed-ir")
	{
		const reviewed = m.sourceIdentity.reviewedBindingIr; assert.equal(reviewed.path,"reviewed.binding-ir.json");
		const raw = await readFile(join(project,reviewed.path)); assert.equal(sha256(raw),reviewed.sourceSha256);
		await writeFile(join(dst,reviewed.path),raw,{flag: "wx"});
	}
	return {
		receipt: result.receiptSha256
		, model: sha256(model)
		, bindingIr: built.bindingIrSha256
		, source: receipt.source.treeSha256
		, archives: receipt.packages.map(p=>({target: p.target,archive: p.artifacts[0],runtime: p.runtimeIdentity})).sort((a,b)=>a.target.localeCompare(b.target))
	};
}

/**
 * Redirect only the canonical build import of the pinned oracle helper. Its oracle,
 * consumer, assertion, negative-probe and cleanup code all execute at their real paths.
 *
 * @param candidate - Clean exact checkout.
 * @param receive - Called only after a real positive build completes.
 * @param cacheOff - Require independent compiler invocations in successor qualifications.
 * @param fixture - The single authenticated test helper whose build calls will be observed.
 */
export function observeOracleBuilds(candidate,receive,cacheOff=false,fixture="type-corpus-native.mjs")
{
	const owner=["owned-checked-record-native-packaging.test.mjs","owned-checked-record-perl-packaging.test.mjs","owned-checked-record-managed-packaging.test.mjs","structural-subtype-npm-installed.test.mjs","php-host-null.test.mjs","php-wasm-host-null.test.mjs","managed-dependent-fin.test.mjs"].includes(fixture)
		|| ["direct-proof-erasure-managed-installed.test.mjs","direct-proof-erasure-language-installed.test.mjs"].includes(fixture)
		|| /^(optional-parameter|direct-proof-erasure)-(native|wit)-installed\.test\.mjs$/u.test(fixture);
	assert.ok(owner||["type-corpus-native.mjs","host-null-systems-installed.mjs","host-null-managed-installed.mjs","dotnet-recursive-callable-acceptance.mjs","php-wasm-tariff-installed.mjs","nested-checked-record-jvm-installed-tests.mjs"].includes(fixture));
	const helper = pathToFileURL(resolve(candidate,owner?"tests":"tests/helpers",fixture)).href;
	const original = pathToFileURL(resolve(candidate,"src/build/canonical-build.mjs")).href;
	const token = Symbol.for("lean-bridge-vo1224-positive-build-observer");
	assert.ok(!Object.hasOwn(globalThis,token)); globalThis[token]=receive;
	const proxy = "data:text/javascript,"+encodeURIComponent([
		"import { buildCanonicalProject as build } from "+JSON.stringify(original)+";"
		, "export async function buildCanonicalProject(options) {"
		, cacheOff ? '  const actual = {...options,cache:{policy:"off",directory:null}};' : "  const actual = options;"
		, "  const built = await build(actual);"
		, "  await globalThis[Symbol.for('lean-bridge-vo1224-positive-build-observer')](built,options,actual);"
		, "  return built;"
		, "}"
	].join("\n"));
	const resolveImport = (specifier,context,next)=>{
		if(context.parentURL===helper && specifier===(owner?"../src/build/canonical-build.mjs":"../../src/build/canonical-build.mjs")) return {url: proxy,shortCircuit: true};
		return next(specifier,context);
	};
	const hooks = registerHooks({resolve: resolveImport});
	return ()=>{ hooks.deregister(); delete globalThis[token]; };
}

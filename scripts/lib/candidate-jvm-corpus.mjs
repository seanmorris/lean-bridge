/** @file Bind the Java and Kotlin public calls to their actual installed Maven artifacts. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const jvmFixtures = {
	callables: ["CALLABLE","callables",60000,[6,6],"installed Java and Kotlin callables preserve nineteen primitives on both source paths"]
	, "structured-callables": ["STRUCTURED_CALLABLE","structured",50000,[13,15],"installed Java and Kotlin structured callables preserve typed values and ownership on both authoring paths"]
	, compounds: ["COMPOUND","compounds",20000,[10,11],"installed Java and Kotlin compounds preserve copied values on both source paths"]
};
// Keep the original three-suite producer and its historical replay unchanged.
export const jvmFieldFixtures={collections: ["COLLECTION","collections",100000,[8,8],"installed Java and Kotlin collections preserve copied values on both source paths"]};
export const jvmContainerFixtures={
	aliases: ["ALIAS","aliases",3000,[12,12],"installed Java and Kotlin aliases retain named contracts and target semantics on both source paths"]
	, variants: ["VARIANT","variants",100000,[10,10],"installed Java and Kotlin variants preserve constructors and runtime-only execution"]
};
export const jvmFieldSuites={...jvmFieldFixtures,...jvmContainerFixtures};
const fixtures={...jvmFixtures,...jvmFieldSuites};
/**
 * Select a closed corpus or field coordinate; never let an archive supply its own fixture.
 *
 * @param key - Suite selected by the verifier.
 */
export function jvmFixtureSpec(key)
{
	assert.ok(Object.hasOwn(fixtures,key),key);return fixtures[key];
}
const collectionWitnesses={
	java: ["7282bbd34a8d75dc0d456e17f4ed10431695cc948c797ac40efeff88d293b186","0f793a67aef08abffc1dc50b5d432948d4bca499ad86ae43ef0e33f6c853d1f7","9882af05df6f7633f545a7be607a0b83eacc0fb6c99dc06f5e0c42fef7b6f996"]
	, kotlin: ["9e5366e788b2c1539018bb541c047a0c18d442793a43d5b124962e84b202a322","222205224424fe5b56819c0bea566de80f3a66b2fdb11b3f9c02f4e3cf5c430f","addd64aaf74ddd13b82f3116cb91e477f8f1c44b3a831f5e565658ccbacb88eb"]
};

/**
 * Validate one host's compiler and runtime-only observations against the archived package.
 *
 * @param row - Original candidate test report for this language and route.
 * @param pkg - Package from the verified package-set receipt.
 * @param fixture - Reviewed suite identity.
 */
export function jvmCallerEvidence(row,pkg,fixture)
{
	const [,slug,minimum,rejections] = jvmFixtureSpec(fixture), {jvm,profile} = row;
	assert.ok(["java","kotlin"].includes(profile));
	assert.deepEqual(row.packages,[pkg]);
	const archives = Object.fromEntries(pkg.artifacts.map(a=>[a.path,a]));
	const jar = archives["archives/"+slug+"-1.0.0.jar"], pom = archives["archives/"+slug+"-1.0.0.pom"];
	assert.ok(jar && pom && pkg.artifacts.length===2);
	assert.equal(jvm.archiveSha256,jar.sha256); assert.equal(jvm.pomSha256,pom.sha256);
	assert.equal(jvm.deployment["package.jar"].sha256,jar.sha256);
	assert.equal(jvm.bindingIrSha256,row.bindingIrSha256);
	for(const key of ["emptyRepository","emptyUserHome","offline","publicApiOnly","localLibraries","resolvedClasspathOnly","exactPublicSignatures","runtimeOverridesDisabled","repeatExecution","installedSourcesRemoved","compilerFreeExecution","runtimeOnlyExecution","normalExitCleanup"])
		assert.equal(jvm[key],true,key);
	assert.equal(row.sourceRemovedBeforeInstallation,true);
	assert.equal(jvm.runtimeModules.length,1); assert.match(jvm.runtimeModules[0],/^java\.base@22\.0\.2/u);
	assert.match(jvm.javacVersion,/^javac 22\.0\.2\b/u);
	assert.match(jvm.javaVersion,/version "22\.0\.2"/u); assert.match(jvm.mavenVersion,/Apache Maven /u);
	if(profile==="kotlin") assert.match(jvm.kotlin.version,/kotlinc-jvm 2\.2\.0 /u);
	const cases = row.observation.results;
	assert.equal(Number(cases.find(x=>x.id===slug+"/assertions" && x.status==="matched")?.observed.integer),row.checks);
	assert.ok(Number.isSafeInteger(row.checks) && row.checks>minimum);
	assert.equal(cases.filter(x=>x.status==="rejected-at-compile-time").length,rejections[profile==="java" ? 0 : 1]);
	if(fixture==="collections")
	{
		assert.equal(jvm.handoffRemovedBeforeExecution,true);
		const d=row.documentation,f=row.faults;
		assert.deepEqual([jvm.consumerSourceSha256,jvm.signaturesSha256,d.sourceSha256],collectionWitnesses[profile]);
		assert.ok([d.sourceFreeExecution,d.compilerFreeExecution,d.repeatExecution,f.allArenasClosed,f.outputsClearedExactlyOnce,f.normalExitCleanup,f.releaseJarUnchanged].every(v=>v===true));
		assert.ok(f.checkpoints>250 && f.partialInputs===64 && f.malformed.rejected>500 && f.malformed.nativeCalls===0);
		assert.equal(d.stdout,"[[], [3, 2, 1]]\n3\n42\n");assert.equal(cases.find(c=>c.id==="collections/documentation" && c.status==="matched")?.observed.string,d.stdout);
		for(const k of ["calls","rejections"]) assert.equal(Number(cases.find(c=>c.id==="collections/"+k && c.status==="matched")?.observed.integer),k==="calls" ? row.calls : row.rejected);
		assert.ok(row.calls>4000 && row.rejected>=30);
	}
	if(fixture==="structured-callables")
	{
		assert.equal(row.relocatedBeforeInstallation,true);
		if(profile==="kotlin") assert.equal(jvm.handoffRemovedBeforeExecution,true);
	}
	for(const key of ["consumerSourceSha256","declarationsSha256","signaturesSha256","compilerSha256","compiledProjectionSha256","packageReceiptSha256"])
		assert.match(jvm[key],/^[0-9a-f]{64}$/u);
	// Temporary classpath filenames and compiler diagnostics can include scratch paths.
	// Compare actual packages, generated declarations and the concrete caller outcomes.
	return {profile,checks: row.checks
		, rejections: cases.filter(x=>x.status==="rejected-at-compile-time").map(x=>x.id)
		, source: jvm.consumerSourceSha256,declarations: jvm.declarationsSha256
		, signatures: jvm.signaturesSha256,projection: jvm.compiledProjectionSha256
		, outcomes: cases.filter(x=>x.status==="matched").map(x=>[x.id,x.observed])
		, runtimeModules: jvm.runtimeModules};
}

/**
 * Check one complete ordinary/reviewed pair. The uploaded model identifies the two author routes.
 *
 * @param folder - Evidence root of a single clean fixture build.
 * @param fixture - Suite name.
 */
export async function checkJvmCorpusBuild(folder,fixture)
{
	const [,slug,,,name] = jvmFixtureSpec(fixture), json = async f=>JSON.parse(await readFile(f));
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),name);
	const report = await json(join(folder,"report.json"));
	assert.equal(report.schemaVersion,1); assert.equal(report.reports.length,4);
	const routes = [];
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		const dir = join(folder,path), model = await json(join(dir,"model.json"));
		const {receipt,result} = await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json")});
		assert.equal(result.archives,2); assert.equal(receipt.packages.length,1);
		const [pkg] = receipt.packages, rows = report.reports.filter(row=>row.path===path);
		assert.deepEqual([pkg.target,pkg.ecosystem,pkg.role,pkg.name,pkg.version],["maven","maven","component","org.leanbridge:"+slug,"1.0.0"]);
		assert.deepEqual(rows.map(row=>row.profile),["java","kotlin"]);
		assert.equal(model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
		const reviewed = model.sourceIdentity.reviewedBindingIr, conf = await json(join(dir,"lean-bridge.exports.json"));
		if(path==="reviewed-ir")
		{
			assert.ok(reviewed && !Object.hasOwn(conf,"exports"));
			assert.match(reviewed.path,/^[a-z][a-z0-9.-]*\.binding-ir\.json$/u);
			assert.equal(sha256(await readFile(join(dir,reviewed.path))),reviewed.sourceSha256);
		}
		else assert.ok(!reviewed && conf.exports.length>0);
		const callers = [];
		for(const row of rows)
		{
			assert.equal(row.receiptSha256,result.receiptSha256);
			assert.equal(row.modelSha256,sha256(canonicalJson(model)));
			assert.equal(row.sourceTreeSha256,receipt.source.treeSha256);
			assert.equal(row.bindingIrSha256,receipt.profiles[0].bindingIrSha256);
			const caller=jvmCallerEvidence(row,pkg,fixture);
			if(Object.hasOwn(jvmContainerFixtures,fixture))
			{
				const {jvmContainerObservations}=await import("./candidate-jvm-container-fields.mjs");
				caller.fields=jvmContainerObservations(fixture,row,model.bindingIr);
			}
			callers.push(caller);
		}
		routes.push({
			path,artifacts: pkg.artifacts,receipt: result.receiptSha256
			, runtime: pkg.runtimeIdentity,source: receipt.source.treeSha256
			, model: rows[0].modelSha256,bindingIr: rows[0].bindingIrSha256,callers
		});
	}
	return routes;
}

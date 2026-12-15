/** @file Authenticate the four historical nested-record Maven handoffs independently. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {jvmFieldOrigin} from "./candidate-native-field-origin.mjs";
const pins={
	"ordinary-full": "70b21f4911688276c6f5d94304d34ff092c74763e945240194365877c978698b"
	, "ordinary-result-only": "e01015997837a184e3206a2d2b6e5e426f7338371a28b3537bbd3210b88f8e2d"
	, "reviewed-full": "250a053f67dfffe968e193e6ba1dac464876975382eb0c7fc91bfce904ce9aca"
	, "reviewed-result-only": "8ae1243acce8508bee1e4c04eb133ce542fc635a4798043cde05b6a49b838dad"};
export const nestedMavenRoutes=Object.keys(pins);

/**
 * Compute the SHA-256 digest of a canonical Maven control value.
 *
 * @param v - Value to encode as canonical JSON.
 */
export const hash=v=>sha256(canonicalJson(v));
const controlPins={
	"ordinary-full": "f43681b398711170ee494bc0d125379216943211bb1d7cfcd69afe184687aaee"
	, "ordinary-result-only": "c915269f5dbc083646490f14361ba4224683a71a1f75158b92c242e310ca73b5"
	, "reviewed-full": "4dba674d9f9ff7dd9f7ce6000a8ae7e151a831a8d07bad625b0e2493166214ec"
	, "reviewed-result-only": "491189701238cf671fcaf1bb3d8f030961d2b03f8b6c3fb9d41863d60bc8a680"};
/**
 * Identify the nested Maven control for an author and install mode.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param mode - Install or application mode under test.
 */
export async function nestedMavenControl(route,mode)
{
	const ref=await historicalNestedMaven(route,mode),key=route+"-"+mode;
	const b=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/nested-maven-build-controls/"+key+".json",import.meta.url));
	assert.equal(sha256(b),controlPins[key]);const c=JSON.parse(b);assert.deepEqual([c.route,c.mode,c.reference,c.hosted,c.report,c.build,c.runtime],[route,mode,pins[key],ref.hosted,ref.report,ref.build,ref.runtime]);
	for(const h of ["java","kotlin"])
	{assert.deepEqual([c.clients[h].positions,c.clients[h].source,c.clients[h].api,JSON.parse(c.clients[h].stdout)],
		[ref.callers[h].positions,ref.callers[h].source,ref.callers[h].api,ref.callers[h].counts]);}return c;
}
/**
 * Read the retained Maven observations for this route.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param mode - Install or application mode under test.
 */
export async function historicalNestedMaven(route,mode)
{
	const key=route+"-"+mode;assert.ok(Object.hasOwn(pins,key));const suite="jvm-nested-"+key;
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/"+suite+".json",import.meta.url));assert.equal(sha256(b),pins[key]);const r=JSON.parse(b);
	assert.deepEqual([r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion,r.scope,r.suite,r.route,r.mode],
		[corpusCandidate,jvmFieldOrigin.verifier,jvmFieldOrigin.run,jvmFieldOrigin.job,1,"success","installed-jvm-fields",suite,route,mode]);return r;
}
/**
 * Authenticate the local Maven control against its recorded reference.
 *
 * @param root - Root directory for this isolated replay.
 * @param ref - Expected public Packet observations.
 */
export async function readNestedMavenControl(root,ref)
{
	const {route,mode}=ref,dir=join(root,"records",route,mode),get=p=>readFile(join(dir,p));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json")});assert.equal(result.receiptSha256,ref.build.receiptSha256);
	const [pkg]=receipt.packages;assert.deepEqual([receipt.packages.length,pkg.target,pkg.name,pkg.version,pkg.role,pkg.runtimeIdentity,pkg.runtimeDelivery,pkg.requires],
		[1,"maven","org.leanbridge:nestedcheckedrecords","1.0.0","component",ref.runtime,"embedded",[]]);
	assert.deepEqual(Object.fromEntries(pkg.artifacts.map(a=>[a.path,a.sha256])),ref.build.archives);
	const reportBytes=await get("report.json");assert.equal(sha256(reportBytes),ref.report);const report=JSON.parse(reportBytes);
	assert.deepEqual([report.producerCommit,report.route,report.mode,report.receipt,report.builds],[ref.candidate,route,mode,receipt,[ref.build,ref.build]]);
	assert.deepEqual([report.independentBuilds,report.reproducible,report.authorInputsUnchanged,report.sourceRemovedBeforeInstallation,report.offlineInstall,report.relocatedInstallation,report.compilerFreeReplay,report.sourceFreeDeployment],[2,...Array(7).fill(true)]);
	let author;for(const i of [0,1])
	{
		const b=p=>get("build-"+i+"/"+p),modelBytes=await b("model.json"),m=JSON.parse(modelBytes),config=await b("lean-bridge.exports.json");
		assert.deepEqual([sha256(modelBytes),sha256(await b("native-jvm.json")),sha256(await b("package-set-receipt.json")),m.bindingIrSha256],
			[ref.build.modelSha256,ref.build.compiledSha256,ref.build.receiptSha256,ref.build.bindingIrSha256]);
		const inputs=Object.fromEntries(JSON.parse(await b("author-inputs.json")).map(f=>[f.path,f.sha256]));
		assert.deepEqual(Object.keys(inputs).sort(),["LICENSE","NestedCheckedRecords.lean","lakefile.toml","lean-bridge.exports.json","lean-toolchain","package.json",...route==="reviewed"?["api.binding-ir.json"]:[]].sort());
		const review=route==="reviewed"?sha256(await b("api.binding-ir.json")):null;
		assert.deepEqual([inputs["NestedCheckedRecords.lean"],inputs["lean-bridge.exports.json"],inputs["api.binding-ir.json"]??null,m.sourceIdentity.exportConfigurationSource,m.sourceIdentity.sourceTreeSha256,m.sourceIdentity.reviewedBindingIr?.sourceSha256??null],
			[sha256(await b("NestedCheckedRecords.lean")),sha256(config),review,config.toString(),receipt.source.treeSha256,review]);
		const current={tree: receipt.source.treeSha256,config: sha256(config),review,inputs};if(author)assert.deepEqual(current,author);else author=current;
	}
	const clients={};for(const h of ["java","kotlin"])
	{
		const c=report.consumers.find(x=>x.profile===h),source=sha256(await get("consumer."+(h==="java"?"java":"kt")));
		assert.equal(source,ref.callers[h].source);assert.deepEqual(c.observations.map(o=>o.stage),["installed","relocated","source-free"]);
		const {stdout}=c.observations[0].run;for(const o of c.observations)
		{assert.deepEqual(o.run,{code: 0,stdout,stderr: ""});assert.deepEqual(JSON.parse(stdout),ref.callers[h].counts);}
		clients[h]={source,stdout,api: ref.callers[h].api,positions: ref.callers[h].positions};
	}return {route,mode,hosted: ref.hosted,reference: pins[route+"-"+mode],report: ref.report,author,clients,build: ref.build,runtime: ref.runtime};
}

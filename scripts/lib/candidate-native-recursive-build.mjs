/** @file Verify one original two-language recursive install, including both relocated callers and the shared-runtime probe. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {recursiveCallableCConsumer,parseRecursiveCallableCResult} from "../../tests/helpers/c-recursive-callable-fixture.mjs";
import {recursiveCallableCppConsumer,parseRecursiveCallableCppResult} from "../../tests/helpers/cpp-recursive-callable-fixture.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
export const nativeRecursiveSuite="cpp-recursive-callable-package";
export const nativeRecursiveTitle="prepared recursive C/C++ callbacks share one runtime after relocation and source removal";
const routes=["ordinary-source","reviewed-ir"],hosts=["c","cpp"],digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);
/**
 * Identify the original recursive C and C++ application sources.
 */
export async function recursiveCFamilySources()
{
	return {c: recursiveCallableCConsumer(),cpp: await recursiveCallableCppConsumer()};
}
/**
 * Check the recursive application observations against the original callers.
 *
 * @param r - Recorded evidence for the selected release.
 * @param sources - Pinned source identities.
 */
export function checkOriginalCFamilyObservations(r,sources)
{
	assert.equal(r.profile,"cpp");assert.ok(routes.includes(r.path));
	for(const k of ["sourceRemovedBeforeInstallation","relocatedBeforeInstallation"])assert.equal(r[k],true);
	for(const s of [r.safety,r.combined])
	{
		for(const k of ["archivesRemoved","compilerFreeExecution","sourceFreeExecution"])assert.equal(s[k],true);
		assert.deepEqual(s.sanitizers,["address","leak","undefined"]);
	}
	assert.equal(r.safety.startupLeakBaseline.unchangedAfterConversions,true);
	assert.deepEqual(r.combined.reports.map(s=>s.name),["c-first","cpp-first"]);
	for(const s of r.combined.reports)
	{
		assert.deepEqual(s.observed,{callbacks: 64,checks: 421,components: 1,identities: 0,iterations: 32,runtimeInitializations: 1});digest(s.consumerSha256);digest(s.executableSha256);
	}
	for(const host of hosts)
	{
		const row=host==="c"?r.companionC:r,parse=host==="c"?parseRecursiveCallableCResult:parseRecursiveCallableCppResult;
		assert.equal(row.offlineInstall,true);assert.equal(row.compilerFreePath,true);assert.equal(row.checks,row.result.checks);
		assert.equal(row.consumerSha256,sha256(sources[host]));assert.deepEqual(parse(JSON.stringify(row.result)),row.result);
	}
}
/**
 * Inspect both native recursive builds and the shared runtime.
 *
 * @param folder - Working directory for the trial.
 * @param suite - Selected application or signature suite.
 * @param shared - Directory containing the shared release artifacts.
 */
export async function checkNativeRecursiveBuild(folder,suite,shared)
{
	assert.equal(suite,nativeRecursiveSuite);
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),nativeRecursiveTitle);
	const {reports}=JSON.parse(await readFile(join(folder,"report.json")));assert.deepEqual(reports.map(r=>r.path),routes);
	const sources=await recursiveCFamilySources(),rows=[];
	for(const r of reports)
	{
		checkOriginalCFamilyObservations(r,sources);
		const route=r.path,dir=join(folder,route),handoff=join(dir,"handoff");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: shared?join(shared,route,"handoff"):handoff});
		assert.deepEqual(receipt.packages,r.packages);assert.deepEqual(receipt.packages.map(p=>p.target),hosts);
		assert.equal(receipt.packages[0].runtimeIdentity,receipt.packages[1].runtimeIdentity);
		const mb=await readFile(join(dir,"model.json")),model=JSON.parse(mb),binding=hashBindingIr(model.bindingIr),contract=portableRecursiveContract(model.bindingIr);
		assert.deepEqual([r.sourceTreeSha256,r.modelSha256,r.bindingIrSha256],[receipt.source.treeSha256,sha256(mb),binding]);
		assert.equal(model.sourceIdentity.sourceTreeSha256,r.sourceTreeSha256);assert.equal(model.bindingIrSha256,binding);
		assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json")));assert.deepEqual(Object.keys(cfg.targets).sort(),hosts);
		for(const pkg of receipt.packages)
		{
			const host=pkg.target,row=host==="c"?r.companionC:r;
			assert.deepEqual(cfg.targets[host],{name: "structured",version: "1.0.0"});
			assert.deepEqual([pkg.name,pkg.version,pkg.ecosystem,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires],["structured","1.0.0",host,"native-library-v1","component","embedded",[]]);
			const [archive]=pkg.artifacts;assert.deepEqual(pkg.artifacts.map(f=>f.path),["archives/structured-1.0.0-"+host+".tar.gz"]);
			const caller=await readFile(join(dir,host+"-caller."+host));assert.equal(caller.toString(),sources[host]);
			const t=JSON.parse(await readFile(join(dir,host+"-relocation.json")));
			assert.deepEqual([t.profile,t.source,t.archive,t.runtime,t.binding,t.runpath,t.compilerFreeExecution],[host,sha256(caller),archive.sha256,pkg.runtimeIdentity,binding,"$ORIGIN/lib",true]);
			assert.deepEqual(t.runs.map(e=>e.relocated),[false,true]);
			const lib="libstructured"+(host==="c"?"_gmp":"")+".so";
			for(const e of t.runs)
			{
				assert.deepEqual(JSON.parse(e.stdout),row.result);assert.equal(e.stdout,t.runs[0].stdout);assert.deepEqual(e.libraries,t.runs[0].libraries);
				assert.ok(e.libraries.includes("libleanshared.so")&&e.libraries.includes(lib));
				for(const n of e.libraries)digest(r.combined.libraries[n]);
			}
			for(const h of [t.header,t.manifest,t.fileSet,t.executable,t.compiler.sha256])digest(h);
			rows.push({
				path: route
				, profile: host
				, archive
				, receipt: result.receiptSha256
				, tree: r.sourceTreeSha256
				, model: r.modelSha256
				, binding
				, runtime: t.runtime
				, contract
				, header: t.header
				, manifest: t.manifest
				, files: t.fileSet
				, source: t.source
				, compiler: t.compiler
				, checks: row.checks
				, stdout: sha256(t.runs[0].stdout)
				, libraries: r.combined.libraries});
		}
	}
	assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);return rows;
}

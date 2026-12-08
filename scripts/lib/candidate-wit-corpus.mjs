/** @file Check WIT handoffs against both the Wasmtime package contents and the relocated public caller. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { compileCopiedWitModel } from "../../src/backends/wit/copied-model.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { readOwnedPerlCallbackVariantTar as readPackage } from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { witCallableConsumer } from "../../tests/helpers/wit-callable-consumer.mjs";
import { witCompoundConsumer } from "../../tests/helpers/wit-compound-fixture.mjs";
import { witStructuredConsumer } from "../../tests/helpers/wit-structured-callable-fixture.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";
import { componentRecordFields,componentRecordSuites } from "./candidate-component-record-fields.mjs";

export const witSuites={
	"wit-callables": ["wit","callables","CALLABLE","installed WIT callbacks and Lean closures preserve nineteen primitives on both source paths"]
	, "wit-structured-callables": ["wit","structured-callables","STRUCTURED_CALLABLE","installed WIT structured callbacks preserve eight shapes and source-free closure ownership"]
	, "wit-compounds": ["wit","compounds","COMPOUND","installed WIT compounds preserve copied values on both source paths"]
};
const digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);

/**
 * Cross-check the structured caller's original paths and post-handoff run
 * against both its relocated execution and the shipped library identities.
 *
 * @param row - Original installed report for one authoring route.
 * @param libraries - Package-relative paths and hashes verified against the archive.
 * @param result - Output of the same binary after physical relocation (paths removed).
 */
export function checkWitStructuredLibraries(row,libraries,result)
{
	const {libraries: loaded,...rest}=row.result; assert.deepEqual(result,rest);
	assert.deepEqual(row.repeatedExecution,row.result); assert.ok(row.handoffRemovedBeforeRepeatedExecution && row.installedFilesUnchanged);
	assert.equal(Object.keys(row.libraries).length,6); assert.equal(Object.keys(libraries).length,6);
	for(const [path,hash] of Object.entries(libraries))
	{
		assert.deepEqual(row.libraries[path.slice(4)],{path,sha256: hash}); assert.equal(row.installedFiles[path].sha256,hash);
		assert.ok(loaded.some(p=>p.endsWith("/"+path)));
	}
}

/**
 * Match both independent authoring routes without inferring Wasmtime execution
 * from WIT text or successful C compilation alone.
 *
 * @param folder - Original suite output.
 * @param suite - Original installed test to replay.
 * @param shared - First pass's verified archive root when replaying a deduplicated second pass.
 */
export async function checkWitBuild(folder,suite,shared)
{
	const [,fixture,,title]=suite==="wit-collections" ? componentRecordSuites[suite] : witSuites[suite],structured=fixture==="structured-callables",compound=fixture==="compounds",record=fixture==="collections",name=structured ? "structured" : fixture;
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const report=JSON.parse(await readFile(join(folder,"report.json")));assert.deepEqual(report.reports.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	const rows=[]; for(const row of report.reports)
	{
		const {path}=row,dir=join(folder,path),handoff=join(dir,"handoff"),artifactRoot=join(shared??folder,path,"handoff");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot});
		assert.deepEqual(receipt.packages,row.packages);assert.equal(result.archives,1);assert.equal(row.packages.length,1);
		const [pkg]=row.packages,[archive]=pkg.artifacts,base=name+"-1.0.0-wit-wasi";
		assert.deepEqual([pkg.target,pkg.ecosystem,pkg.version,pkg.name,pkg.role,pkg.runtimeDelivery,pkg.requires],["wit-wasi","wit-wasi","1.0.0",name,"component","embedded",[]]);
		assert.equal(archive.path,"archives/"+base+".tar.gz"); const files=readPackage(await readFile(join(artifactRoot,archive.path)),base);
		const manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest);assert.equal(manifest.toString(),canonicalJson(m));
		assert.deepEqual([m.name,m.bindingIrSha256,m.runtimeIdentity,m.wasmtime,m.glibcMinimumVersion],[name,row.bindingIrSha256,pkg.runtimeIdentity,"42.0.1","2.38"]);
		assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
		for(const [f,id] of Object.entries(m.files))
		{
			const b=files.get(f);assert.deepEqual({bytes: b.length,sha256: sha256(b)},id);
		}
		const component=files.get("component/"+name+".wasm");assert.equal(sha256(component),m.componentSha256);
		const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),ir=model.bindingIr;
		assert.deepEqual(files.get("share/lean-bridge/component/model.json"),bytes);assert.deepEqual(JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")),ir);
		assert.deepEqual(model.sourceIdentity,m.sourceIdentity);assert.equal(hashBindingIr(ir),row.bindingIrSha256);assert.equal(model.bindingIrSha256,row.bindingIrSha256);
		assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),pkg.runtimeIdentity);assert.equal(sha256(bytes),row.modelSha256);
		assert.equal(row.sourceTreeSha256,model.sourceIdentity.sourceTreeSha256);assert.equal(row.sourceTreeSha256,receipt.source.treeSha256);assert.equal(result.receiptSha256,row.receiptSha256);
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))),review=model.sourceIdentity.reviewedBindingIr;
		assert.deepEqual(cfg.targets["wit-wasi"],{name,version: "1.0.0"});assert.equal(Boolean(review),path==="reviewed-ir");
		if(review)
		{
			assert.match(review.path,/^[a-z-]+\.binding-ir\.json$/u);assert.equal(review.sourceSha256,sha256(await readFile(join(dir,review.path))));
		}
		else assert.ok(cfg.exports.length);
		assert.equal(row.profile,"wit-wasi");assert.equal(row.sourceRemovedBeforeInstallation,true);
		const libs=Object.fromEntries(Object.entries(m.files).filter(([p])=>/^lib\/lib\w+\.so$/u.test(p)));
		assert.equal(Object.keys(libs).length,6); const libraries=Object.fromEntries(Object.entries(libs).map(([p,id])=>[p,id.sha256]));
		let facts;
		if(compound || record)
		{
			const {wit: w,observation: o}=row;assert.equal(row.handoffRemovedBeforeExecution,true);
			for(const k of ["compilerFreeExecution","installedSourcesRemoved","localLibraries","offline","publicHeadersOnly","runtimeOverridesDisabled","sourcesRemovedBeforeInstall"]) assert.equal(w[k],true);
			assert.equal(w.repeatExecutions,2);assert.equal(w.archiveSha256,archive.sha256);assert.deepEqual(w.packageReceipt,m);assert.equal(w.packageReceiptSha256,sha256(manifest));
			assert.deepEqual(w.libraries,libs);assert.equal(o.primitives,19);assert.equal(o.hostVersion,m.wasmtime);assert.ok(o.copiesSurviveSessionClose && o.checks>30000 && o.rejections>=(record ? 70 : 80));
			for(const p of Object.keys(libs)) assert.ok(o.loadedLibraries.includes(join(w.deploymentRoot,p)));
			const caller=record ? await (await import("../../tests/helpers/wit-collection-fixture.mjs")).witCollectionConsumer() : await witCompoundConsumer();
			assert.equal(w.sourceSha256,sha256(caller));digest(w.compilerSha256);digest(w.executableSha256);digest(w.wasmToolsSha256);
			facts={caller: w.sourceSha256,binary: w.executableSha256,compiler: w.compilerSha256,wasmTools: w.wasmToolsSha256,checks: o.checks,calls: o.calls,rejected: o.rejections,libraries};
			if(record)
			{
				assert.equal(o.records,7);assert.ok(o.checks>100000 && o.calls>2500);
				facts.fields=componentRecordFields(suite,ir,caller);
			}
		}
		else
		{
			assert.ok(row.offlineInstall && row.compilerFreePath);const trace=JSON.parse(await readFile(join(dir,"relocation.json")));
			const source=structured ? await witStructuredConsumer(compileCopiedWitModel(ir,{},{callables: true})) : await witCallableConsumer();
			assert.deepEqual(await readFile(join(dir,"consumer.c")),Buffer.from(source));assert.equal(trace.source,sha256(source));assert.equal(row.consumerSha256,trace.source);assert.equal(trace.archive,archive.sha256);
			assert.equal(trace.runs.length,2);assert.deepEqual(trace.runs[0],trace.runs[1]);assert.deepEqual(trace.runs[0].libraries,libraries);digest(trace.binary);digest(trace.compiler);
			const {result: r}=trace.runs[0];assert.equal(r.checks,row.checks);assert.ok(r.checks>=100);
			if(structured)
			{
				checkWitStructuredLibraries(row,libraries,r);assert.equal(r.shapes,8);assert.ok(r.rejected>30 && r.callbacks>2000 && r.checks>10000);
			}
			facts={caller: trace.source,binary: trace.binary,compiler: trace.compiler,libraries,checks: r.checks,result: r};
		}
		rows.push({path,profile: row.profile,archive,receipt: row.receiptSha256,binding: row.bindingIrSha256,model: row.modelSha256,sourceTree: row.sourceTreeSha256,runtime: pkg.runtimeIdentity,component: m.componentSha256,inner: sha256(manifest),facts});
	}
	return rows;
}

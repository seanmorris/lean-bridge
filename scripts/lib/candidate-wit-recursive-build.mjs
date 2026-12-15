/** @file Check that the relocated Wasmtime programs actually consumed the recursive callback archive from this author. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {compileCallableWitGraphPackageModel} from "../../src/backends/wit/callable-graph-package.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readOwnedPerlCallbackVariantTar as readTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {witRecursiveCallableDocumentation} from "../../tests/helpers/wit-recursive-callable-docs.mjs";
import {witRecursiveCallableMalformed,witRecursiveResultFaultModes} from "../../tests/helpers/wit-recursive-callable-malformed.mjs";
import {witRecursiveCallableValues} from "../../tests/helpers/wit-recursive-callable-values.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";

export const witRecursiveTitle="recursive callable WIT archives execute after removing author and install sources";
export const witRecursiveTyped="tests/fixtures/structured-callable-consumers/wit-recursive-typed.c";
const hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),routes=["ordinary-source","reviewed-ir"];
/**
 * Collect source programs for the recursive WIT client.
 *
 * @param ir - Public binding IR for this author route.
 * @param typed - Typed caller source.
 * @param docs - Generated declarations and documentation under review.
 */
export function witRecursiveProgramSources(ir,typed,docs)
{
	const projection=compileCallableWitGraphPackageModel(ir),{cHost}=projection.manifest;
	const decl=n=>ir.declarations.find(f=>f.name===n).id,call=cHost.values.find(v=>v.declaration===decl("callRecursive")),make=cHost.values.find(v=>v.declaration===decl("makeRecursive"));
	const bindings="#define fixture_callback_create "+call.callbacks[0].create+"\n#define fixture_owned_call "+make.invoke;
	assert.equal(typed.split("/* GENERATED_BINDINGS */").length,2);
	return {consumer: typed.replace("/* GENERATED_BINDINGS */",bindings),values: witRecursiveCallableValues(projection),documentation: docs.example.source,boundary: witRecursiveCallableMalformed(projection)};
}
/**
 * Verify the recursive programs against the exposed WIT declarations.
 *
 * @param ir - Public binding IR for this author route.
 * @param typed - Typed caller source.
 * @param docs - Generated declarations and documentation under review.
 */
export function witRecursivePrograms(ir,typed,docs)
{
	return {contract: portableRecursiveContract(ir),programs: Object.fromEntries(Object.entries(witRecursiveProgramSources(ir,typed,docs)).map(([k,v])=>[k,sha256(v)]))};
}
/**
 * Check the recursive WIT build and its published SDK.
 *
 * @param folder - Working directory for the trial.
 * @param suite - Selected application or signature suite.
 * @param shared - Inputs shared by the suite's package builds.
 * @param readSdk - Read the corresponding installed SDK files.
 */
export async function checkWitRecursiveBuild(folder,suite,shared,readSdk=readTar)
{
	assert.equal(suite,"wit-recursive-callable-package");checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),witRecursiveTitle);
	const r=JSON.parse(await readFile(join(folder,"report.json")));assert.deepEqual([r.schemaVersion,r.mixed,r.compiledLean,r.installedPackage,r.observations.map(x=>x.reviewed)],[1,false,true,true,[false,true]]);
	const docs=await witRecursiveCallableDocumentation(),typed=await readFile(witRecursiveTyped,"utf8"),rows=[];
	for(const [i,s] of r.observations.entries())
	{
		const path=routes[i],root=join(folder,path),handoff=join(root,"handoff"),from=shared?join(shared,path,"handoff"):handoff;
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: from});
		const {package: pkg,installed: v}=s;assert.deepEqual(receipt.packages,[pkg]);const [archive]=pkg.artifacts,base="structured-1.0.0-wit-wasi";
		assert.deepEqual([pkg.name,pkg.version,pkg.ecosystem,pkg.target,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,archive.path],["structured","1.0.0","wit-wasi","wit-wasi","component","embedded",[],1,"archives/"+base+".tar.gz"]);
		const files=readSdk(await readFile(join(from,archive.path)),base),manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest);
		assert.equal(manifest.toString(),canonicalJson(m));assert.deepEqual(m,v.packageReceipt);
		assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
		for(const [k,id] of Object.entries(m.files))
		{const b=files.get(k);assert.deepEqual({sha256: sha256(b),bytes: b.length},id);}
		const model=await readFile(join(root,"model.json")),tree=receipt.source.treeSha256;
		assert.deepEqual(model,files.get("share/lean-bridge/component/model.json"));assert.deepEqual(s.model,JSON.parse(model));
		const ir=s.model.bindingIr;assert.deepEqual(ir,JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")));
		assert.deepEqual([m.kind,m.wasmtime,m.glibcMinimumVersion,m.bindingIrSha256,m.runtimeIdentity,m.sourceIdentity],["lean-bridge-ordinary-wit-package","42.0.1","2.38",hashBindingIr(ir),pkg.runtimeIdentity,s.model.sourceIdentity]);
		assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),pkg.runtimeIdentity);assert.equal(m.sourceIdentity.sourceTreeSha256,tree);
		assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),i===1);assert.equal(m.componentSha256,sha256(files.get("component/structured.wasm")));
		assert.deepEqual(Buffer.from(v.componentBase64,"base64"),files.get("component/structured.wasm"));assert.equal(v.archiveSha256,archive.sha256);
		for(const k of ["checkedSourceUnchanged","witOnly","deterministicReassembly","compilerFreeReassembly"])assert.equal(s[k],true,k);
		for(const k of ["sourceFreeInstallation","compilerFreeExecution","sourceAndHandoffRemovedBeforeExecution","publicHeadersOnly","offline","nodelete"])assert.equal(v[k],true,k);
		assert.deepEqual([s.exports,s.callbacks,s.rejectsRegeneratedSourceDrift,v.repeatExecutions,v.observations.length],[33,18,9,2,2]);
		const {contract,programs}=witRecursivePrograms(ir,typed,docs);assert.equal(s.sourceSha256,sha256(docs.source));
		assert.deepEqual(v.observations[0],v.observations[1]);const o=v.observations[0];
		assert.deepEqual(o.typed,{typed: true,callbacks: 4,releases: 1,owned: true,activeClose: true,independentResult: true});
		assert.deepEqual(o.documentation,{verbatim: true,stdout: docs.example.stdout});const values=o.values;
		assert.deepEqual([values.shapes,values.aliases,values.callbacks,values.releases,values.rejections,values.optionCases,values.resultCases,values.nestedCases],[9,2,758,110,540,7,15,7]);
		assert.ok(values.checks>=values.callbacks+values.rejections);
		assert.deepEqual(Object.keys(v.probes).sort(),[...Object.keys(programs),"boundary.so"].sort());
		for(const [k,p] of Object.entries(v.probes))
		{assert.equal(p.sourceSha256,programs[k==="boundary.so"?"boundary":k]);hex(p.executableSha256);}
		assert.equal(Object.keys(v.libraries).length,6);for(const [k,b] of Object.entries(v.libraries))assert.deepEqual(b,m.files[k]);
		assert.deepEqual(v.resultFaults,witRecursiveResultFaultModes.map(mode=>({mode,runtimeRetired: !mode.startsWith("limit-"),twoSessionsChecked: true,outputUnchanged: true})));
		rows.push({
			path
			, archive
			, receipt: result.receiptSha256
			, tree
			, model: sha256(model)
			, binding: m.bindingIrSha256
			, runtime: m.runtimeIdentity
			, manifest: sha256(manifest)
			, component: m.componentSha256
			, source: s.sourceSha256
			, contract
			, programs
			, probes: v.probes
			, libraries: v.libraries
			, values
			, typed: o.typed
			, documentation: o.documentation
			, faults: v.resultFaults});
	}
	return rows;
}

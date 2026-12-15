/** @file Synthetic capture tests are not compiler or installed release evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {directProofErasureReview,directProofErasureProofs,directProofErasureTargets} from "./helpers/direct-proof-erasure-fixture.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {checkRepairedPerlProofCapture} from "../scripts/lib/repaired-perl-proof-capture.mjs";
import {repairedPerlProofPins,repairedPerlProofRoutes,checkPerlProofClient,repairedPerlProofBoundaryOutput,perlProofBuildOptions,checkPerlProofTools} from "../scripts/lib/repaired-perl-proof-inputs.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Produce synthetic verifier input for the Perl proof package.
 *
 * @param route - Ordinary source or reviewed binding route.
 * @param pass - First or second independent build.
 */
function sample(route,pass="first")
{
	const pin=repairedPerlProofPins[route],ir=directProofErasureReview();if(route==="ordinary-source")ir.declarations[0].parameters[0].name="arg0";
	const configuration={schemaVersion: 1,modules: ["DirectProofErasure"],...route==="ordinary-source"?{exports: ["DirectProofErasure.keep"]}:{},targets: {cpan: directProofErasureTargets.perl[1]}};
	assert.equal(hash(configuration),pin.config);const native=sha256("native runtime"),perl=sha256("perl runtime"),binding=hashBindingIr(ir),componentReceipt=sha256("compiler receipt");
	const model={
		profile: "native-library-v1"
		, pointerBits: 64
		, byteOrder: "little"
		, moduleName: "LeanBridge::DirectProofErasure"
		, component: ir.component
		, bindingIr: ir
		, bindingIrSha256: binding
		, sourceIdentity: {
			sourceTreeSha256: pin.tree
			, exportConfigurationSource: canonicalJson(configuration)
			, exportConfigurationSha256: pin.config
			, lakeDependencies: {snapshotSha256: pin.snapshot}
			,
			...route==="reviewed-ir"?{reviewedBindingIr: {sourceSha256: repairedPerlProofPins.review,semanticSha256: binding}}:{}}
		, exports: [{parameters: [{name: "runtime argument"}],erasedProofs: directProofErasureProofs}]};
	const rows=[{name: "LeanBridge-DirectProofErasure",version: "1.000",role: "component"},{name: "LeanBridge-Runtime",version: "0.0020001",role: "runtime"}];
	const receipt={component: ir.component,source: {treeSha256: pin.tree},profiles: [{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: native}],packages: rows.map(p=>({...p,target: "cpan",ecosystem: "cpan",profile: "native-library-v1",runtimeIdentity: native,runtimeDelivery: p.role==="component"?"dependency":"provided",requires: p.role==="component"?[{ecosystem: "cpan",name: rows[1].name,version: rows[1].version}]:[],artifacts: [{path: "archives/"+p.name+"-"+p.version+".tar.gz",sha256: sha256(p.role),bytes: 12}]}))};
	const manifest={
		schemaVersion: 1
		, profile: "native-library-v1"
		, backend: "perl"
		, component: ir.component
		, configurationSha256: pin.config
		, bindingIrSha256: binding
		, ...route==="reviewed-ir"?{reviewedBindingIrSha256: binding}:{}
		, nativeRuntimeIdentity: native,runtimeIdentity: perl
		, packages: receipt.packages.map(p=>({archive: p.artifacts[0].path.slice(9),sha256: p.artifacts[0].sha256,ecosystem: "cpan",runtimeIdentity: perl,compilerAccess: false}))};
	const component={modelSha256: hash(model),bindingIrSha256: binding,bindingIrFileSha256: hash(ir),erasedProofs: 2,runtimeParameters: 1,nativeComponentReceiptSha256: componentReceipt};
	const packages=Object.fromEntries(rows.map(p=>[p.role,{
		distribution: p.name
		, version: p.version
		, module: p.role==="component"?"LeanBridge::DirectProofErasure":"LeanBridge::Runtime"
		, nativeRuntimeIdentity: native
		, runtimeIdentity: perl
		, runtimeVersion: rows[1].version
		, prebuilt: perlProofConfigs.map(c=>({abi: {api_version: c.split(".")[1],useithreads: c.endsWith("-threaded")?"define":""},path: c+".so"}))
		, files: {...Object.fromEntries(perlProofConfigs.map(c=>[c+".so",sha256(c)])),...p.role==="component"?{"model.json": hash(model),"binding-ir.json": hash(ir),"native-component.json": componentReceipt}:{"lib/LeanBridge/Runtime/runtime.json": native}}} ]));
	const d={configuration,manifest,receipt,model,component,packages};
	const c={product,pass,route,targets: ["cpan"],cache: {policy: "off",directory: null},author: sha256(route+pass+"source"),output: sha256(route+pass+"output"),tree: pin.tree,model: hash(model),binding,config: pin.config,review: route==="reviewed-ir"?repairedPerlProofPins.review:null,nativeRuntime: native,perlRuntime: perl,receipt: hash(receipt),archives: Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]])),manifest: hash(manifest),snapshot: pin.snapshot,component: componentReceipt};
	return {c,d};
}
test("Perl proof captures join one actual ABI model to both distribution roles and all four prebuilt variants",()=>{
	const roots=new Set();for(const route of repairedPerlProofRoutes)for(const pass of ["first","second"])
{const {c,d}=sample(route,pass);checkRepairedPerlProofCapture(c,d,roots);}assert.equal(roots.size,8);
});
test("Perl proof captures reject stale source, cache use, missing witnesses, runtime substitution and missing ABIs",()=>{
	for(const edit of [
		(c)=>{c.cache.policy="read-write";}
		, (c,d)=>{d.model.exports[0].parameters.push({name: "_before"});}
		, (c,d)=>{d.component.erasedProofs=1;}
		, (c,d)=>{d.model.sourceIdentity.lakeDependencies.snapshotSha256="0".repeat(64);}
		, (c,d)=>{d.manifest.runtimeIdentity="0".repeat(64);}
		, (c,d)=>{d.receipt.packages[0].requires=[];}
		, (c,d)=>{d.packages.runtime.prebuilt.pop();}
		, (c,d)=>{d.packages.component.files["model.json"]="0".repeat(64);}
	]){const {c,d}=sample("ordinary-source");edit(c,d);assert.throws(()=>checkRepairedPerlProofCapture(c,d,new Set()));}
	const {c,d}=sample("reviewed-ir"),roots=new Set();checkRepairedPerlProofCapture(c,d,roots);assert.throws(()=>checkRepairedPerlProofCapture(c,d,roots),/reused Perl proof compiler root/);
});
test("public Perl proof observations need both callers, both installation modes and every declared ABI",()=>{
	const source=Buffer.from("original"),bounds=Buffer.from("bounds"),client={component: sha256("component"),runtime: sha256("runtime"),installs: perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>({configuration,mode,caller: sha256(source),probe: sha256(bounds),checks: 1005,cold: ["direct-proof-perl:1005\n",repairedPerlProofBoundaryOutput],relocated: ["direct-proof-perl:1005\n",repairedPerlProofBoundaryOutput],traces: Object.fromEntries(["component","runtime"].map(role=>[role,{archive: sha256(role),operation: mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only"}]))})))};
	checkPerlProofClient(client,source,bounds);
	for(const edit of [v=>{v.installs.pop();},v=>{v.installs[0].mode="build-xs";},v=>{v.installs[2].relocated=[];},v=>{v.installs[1].traces.component.operation="prebuilt-xs";}])
{const other=structuredClone(client);edit(other);assert.throws(()=>checkPerlProofClient(other,source,bounds));}
});
test("the boundary Perl program rejects erased slots and bad UInt32 values without swallowing its own assertions",()=>{
	const s=readFileSync(new URL("./fixtures/candidate-perl-proof/boundary.pl",import.meta.url)).toString();
	for(const token of ["2147483647","4294967295","4294967296","$keep->()","$keep->(1, 0, 1)","$keep->(42)"])assert.ok(s.includes(token));
	assert.doesNotMatch(s,/eval\s*\{[^}]*\bdie\b/u);
});
test("the compiler receives the exact captured Lake snapshot; missing or stale captures fail before compilation",()=>{
	for(const route of repairedPerlProofRoutes)
{
		const lakeSnapshot={sha256: repairedPerlProofPins[route].snapshot},p={projectRoot: "/synthetic-proof-source",lakeSnapshot},environment={};
		const o=perlProofBuildOptions(p,route,"/synthetic-proof-output",environment);assert.equal(o.lakeSnapshot,lakeSnapshot);assert.equal(o.environment,environment);
		assert.deepEqual(o,{projectRoot: p.projectRoot,outputRoot: "/synthetic-proof-output",targets: ["cpan"],environment,lakeSnapshot,cache: {policy: "off",directory: null}});
		assert.throws(()=>perlProofBuildOptions({projectRoot: p.projectRoot},route,"/synthetic-proof-output",environment));
		assert.throws(()=>perlProofBuildOptions({...p,lakeSnapshot: {sha256: "0".repeat(64)}},route,"/synthetic-proof-output",environment));
}
});
test("producer tool evidence requires actual version/threading identities and four different executables",()=>{
	const tools=Object.fromEntries(perlProofConfigs.map(configuration=>[configuration,{configuration,executableSha256: sha256(configuration),identity: {version: configuration.split("-")[0],archname: "x86_64-linux",ivsize: "8",ptrsize: "8",useithreads: configuration.endsWith("-threaded")?"define":null,usemultiplicity: configuration.endsWith("-threaded")?"define":null}}]));
	checkPerlProofTools(tools);
	for(const edit of [v=>{delete v["5.38.2-threaded"];},v=>{v["5.36.3-threaded"].identity.useithreads=null;},v=>{v["5.38.2-unthreaded"].identity.version="5.36.3";},v=>{v["5.38.2-threaded"].executableSha256=v["5.36.3-threaded"].executableSha256;}])
{
		const copy=structuredClone(tools);edit(copy);assert.throws(()=>checkPerlProofTools(copy));
}
});

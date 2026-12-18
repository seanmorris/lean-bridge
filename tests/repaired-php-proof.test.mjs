/** @file Synthetic verifier tests only; these objects are not compiler or installed-release evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {sourceApiIdentity} from "../src/analyze/semantic-model.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {checkPhpProofCapture} from "../scripts/lib/repaired-php-proof-capture.mjs";
import {phpProofPins,phpProofProfiles,phpProofRoutes,phpProofBoundaryOutput,proofBoundarySource,checkPhpProofExecutions} from "../scripts/lib/repaired-php-proof-inputs.mjs";
import {directProofErasureReview,directProofErasureProofs,directProofErasureTargets} from "./helpers/direct-proof-erasure-fixture.mjs";
import {zendFinTuples} from "../scripts/lib/candidate-zend-direct-fin.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Build a synthetic PHP proof capture from the test application.
 *
 * @param data - Fixture model and artifact identities.
 * @param route - Ordinary source or reviewed binding route.
 * @param pass - First or second independent build.
 */
function capture(data,route,pass="first")
{
	return {
		product
		, route
		, pass
		, targets: phpProofProfiles
		, cache: {policy: "off",directory: null}
		, author: sha256(route+pass+"author")
		, output: sha256(route+pass+"output")
		, configuration: phpProofPins[route].config
		, manifest: hash(data.manifest)
		, models: {native: hash(data.native.model),zend: hash(data.zend.model)}
		, receipts: {combined: hash(data.receipt),native: hash(data.native.receipt),zend: hash(data.zend.receipt)}};
}
/**
 * Prepare a PHP proof application and its compiler inputs.
 *
 * @param route - Ordinary source or reviewed binding route.
 */
function sample(route)
{
	const pin=phpProofPins[route],ir=directProofErasureReview();
	if(route==="ordinary-source")ir.declarations[0].parameters[0].name="arg0";
	const configuration={schemaVersion: 1,modules: ["DirectProofErasure"],...route==="ordinary-source"?{exports: ["DirectProofErasure.keep"]}:{},targets: Object.fromEntries(phpProofProfiles.map(p=>directProofErasureTargets[p]))};
	assert.equal(hash(configuration),pin.config);
	const component=ir.component,binding=hashBindingIr(ir),source={treeSha256: pin.tree},base={schemaVersion: 1,component,source};
	const profiles=[{name: "native",target: "php-native",id: "native-library-v1",bits: 64,prefix: "profiles/native/",runtime: sha256("native runtime")}
		, {name: "zend",target: "php-wasm",id: "php-wasm-copied-v1",bits: 32,prefix: "profiles/php-wasm/",runtime: sha256("wasm runtime")}];
	const data={configuration,components: {}
		, manifest: {
			schemaVersion: 2,kind: "lean-bridge-multi-profile-release",component
			, source: {treeSha256: pin.tree,lakeSnapshotSha256: pin.snapshot,configurationSha256: pin.config,toolchain: "leanprover/lean4:v4.32.2"}
			, ...route==="reviewed-ir"?{reviewedBindingIrSha256: binding}:{}
			, sourceApiSha256: sourceApiIdentity(ir).sha256
			, profiles: []
			, packages: []
			, policies: {sourceReadOnly: true,profilesCompiledOnce: true,componentBinariesRebuiltByProjection: false}}
		, receipt: {...base,profiles: [],packages: []}};
	for(const p of profiles)
	{
		const abi={id: p.id,bindingIrSha256: binding,runtimeIdentity: p.runtime},entries=p.name==="native"?[{role: "component",ecosystem: "composer",name: "example/directprooferasure"}]:[
			{role: "runtime",ecosystem: "npm",name: "@lean-bridge/php-wasm-copied-runtime"}
			, {role: "component",ecosystem: "npm",name: "@example/directprooferasure-php-wasm"}
			, {role: "api",ecosystem: "composer",name: "example/directprooferasure-php-wasm"}];
		const coord=e=>({ecosystem: e.ecosystem,name: e.name,version: "1.0.0"}),prefix=p.name==="native"?"archives/":"packages/php-wasm/archives/";
		const packages=entries.map(e=>({target: p.target
			, ...coord(e)
			, role: e.role
			, profile: p.id
			, runtimeIdentity: p.runtime
			, runtimeDelivery: p.name==="native"?"embedded":e.role==="runtime"?"provided":"dependency"
			, requires: p.name==="native"||e.role==="runtime"?[]:e.role==="component"?[coord(entries[0])]:[coord(entries[1]),coord(entries[0])]
			, artifacts: [{path: prefix+e.role+(e.ecosystem==="npm"?".tgz":".zip"),bytes: 21,sha256: sha256(p.name+e.role)}]}));
		const receipt={...base,profiles: [abi],packages},model={
			profile: p.id
			, pointerBits: p.bits
			, byteOrder: "little"
			, component
			, bindingIr: structuredClone(ir)
			, bindingIrSha256: binding
			, sourceIdentity: {
				sourceTreeSha256: pin.tree
				, exportConfigurationSource: canonicalJson(configuration)
				, exportConfigurationSha256: pin.config
				, lakeDependencies: {snapshotSha256: pin.snapshot}
				,
				...route==="reviewed-ir"?{reviewedBindingIr: {sourceSha256: phpProofPins.review,semanticSha256: binding}}:{}}
			, exports: [{parameters: [{name: ir.declarations[0].parameters[0].name}],erasedProofs: structuredClone(directProofErasureProofs)}]};
		// Projection order is intentionally different from the sorted package-set receipt.
		const archives=[...packages].reverse().map(e=>({...coord(e),role: e.role,archive: e.artifacts[0].path.split("/").at(-1),bytes: 21,sha256: e.artifacts[0].sha256}));
		const release={configurationSha256: pin.config,bindingIrSha256: binding,component,profile: p.id,packages: archives,...p.name==="native"?{nativeRuntimeIdentity: p.runtime}:{runtimeIdentity: p.runtime}};
		const part={model,receipt,release,componentReceipt: sha256(p.name+" compiler receipt"),...p.name==="zend"?{packageSet: {archives}}:{}};data[p.name]=part;
		data.components[p.name==="native"?"native":"phpWasm"]={
			modelSha256: hash(model)
			, bindingIrSha256: binding
			, bindingIrFileSha256: hash(ir)
			, erasedProofs: 2
			, runtimeParameters: 1
			, [p.name==="native"?"nativeComponentReceiptSha256":"componentReceiptSha256"]: part.componentReceipt};
		data.manifest.profiles.push({profile: p.id,target: p.target,path: p.prefix.slice(0,-1),bindingIrSha256: binding,evidence: {path: p.prefix+(p.name==="native"?"native/component/native-component.json":"php-wasm/component/php-wasm-component.json"),sha256: part.componentReceipt}});
		data.manifest.packages.push({target: p.target,path: p.prefix+(p.name==="native"?"archives":"packages/php-wasm"),receipt: {path: p.prefix+(p.name==="native"?"native-release.json":"packages/php-wasm/php-wasm-package-set.json"),sha256: hash(p.name==="native"?release:part.packageSet)},archives: archives.map(a=>({path: p.prefix+prefix+a.archive,sha256: a.sha256}))});
		data.receipt.profiles.push(abi);data.receipt.packages.push(...packages.map(e=>({...e,artifacts: e.artifacts.map(a=>({...a,path: p.prefix+a.path}))})));
	}
	return data;
}
test("PHP proof capture joins both ABIs and all archive roles without assuming projection sort order",()=>{
	const roots=new Set();for(const route of phpProofRoutes)for(const pass of ["first","second"])
{const d=sample(route);checkPhpProofCapture(capture(d,route,pass),d,roots);}assert.equal(roots.size,8);
});
test("proof compiler captures reject cache use, substituted products and repeated compiler roots",()=>{
	const route="ordinary-source",d=sample(route),c=capture(d,route),roots=new Set();checkPhpProofCapture(c,d,roots);assert.throws(()=>checkPhpProofCapture(c,d,roots),/reused proof compiler root/);
	for(const edit of [v=>{v.cache.policy="read-write";},v=>{v.product="0".repeat(40);},v=>{v.targets=["php-native"];},v=>{v.models.zend="0".repeat(64);}])
{const changed=structuredClone(c);edit(changed);assert.throws(()=>checkPhpProofCapture(changed,d,new Set()));}
});
test("proof captures reject stale source/configuration, missing profiles and mismatched compiled APIs",()=>{
	for(const route of phpProofRoutes)for(const edit of [
		d=>{d.manifest.source.lakeSnapshotSha256="0".repeat(64);}
		, d=>{d.configuration.modules=[];}
		, d=>{d.manifest.profiles.pop();}
		, d=>{d.receipt.profiles[1].runtimeIdentity="0".repeat(64);}
		, d=>{d.zend.model.pointerBits=64;}
		, d=>{d.native.model.sourceIdentity.exportConfigurationSource="{}";}
		, d=>{d.zend.model.bindingIr.declarations[0].parameters[0].name="wrong";}
		, d=>{d.native.model.exports[0].parameters.push({name: "_before"});}
		, d=>{d.native.model.exports[0].erasedProofs.pop();}
		, d=>{d.manifest.policies.profilesCompiledOnce=false;}
	]){const d=sample(route);edit(d);assert.throws(()=>checkPhpProofCapture(capture(d,route),d,new Set()));}
});
test("proof captures bind component archives and transitive runtime closure, not only archive counts",()=>{
	for(const edit of [
		d=>{d.receipt.packages[0].artifacts[0].bytes++;}
		, d=>{d.zend.release.packages[0].sha256="0".repeat(64);}
		, d=>{d.zend.packageSet.archives=[];}
		, d=>{d.zend.receipt.packages.find(p=>p.role==="api").requires.pop();}
		, d=>{d.native.receipt.packages[0].name="example/other";}
		, d=>{d.native.receipt.component={id: "other"};}
	]){const d=sample("reviewed-ir");edit(d);assert.throws(()=>checkPhpProofCapture(capture(d,"reviewed-ir"),d,new Set()));}
});
test("proof captures bind both retained compiler model hashes and erased witness counts",()=>{
	for(const edit of [
		d=>{d.components.native.modelSha256="0".repeat(64);}
		, d=>{d.components.phpWasm.runtimeParameters=3;}

		, d=>{d.components.phpWasm.erasedProofs=0;}
		, d=>{d.components.native.nativeComponentReceiptSha256="0".repeat(64);}
	]){const d=sample("ordinary-source");edit(d);assert.throws(()=>checkPhpProofCapture(capture(d,"ordinary-source"),d,new Set()));}
});
test("both erased argument names and UInt32 boundaries are checked by real public PHP calls",()=>{
	const raw=readFileSync(new URL("./fixtures/candidate-php-proof/boundary.php",import.meta.url));
	for(const route of phpProofRoutes)for(const profile of phpProofProfiles)
{
		const src=proofBoundarySource(raw,route,profile).toString();assert.doesNotMatch(src,/__(?:WORD_CONSTRUCTOR|PARAMETER)__/u);
		assert.ok(src.includes("['-1', '4294967296']"));assert.ok(src.includes("['_before', '_after']"));assert.ok(src.includes("'2147483647', '4294967295'"));
		assert.ok(src.includes(route==="ordinary-source"?"'arg0'":"'value'"));assert.equal(src.includes("BigInteger::of"),profile==="php-wasm");assert.doesNotMatch(src,/\bassert\(/u);
}
	assert.throws(()=>proofBoundarySource(raw,"unknown","php-native"));assert.throws(()=>proofBoundarySource(Buffer.from("<?php"),"ordinary-source","php-native"));
});
test("PHP proof execution observations require Node/Chromium, both loading phases and both lexical modes",()=>{
	for(const which of ["original","boundary"])
{
		const rows=zendFinTuples.map(at=>({at,observation: {output: which==="original"?"direct-proof-php:1005\n":phpProofBoundaryOutput,word_bits: 32,php: "8.4.1"}}));checkPhpProofExecutions(which,rows);
		for(const edit of [v=>{v.pop();},v=>{v[0].at=v[1].at;},v=>{v[0].observation.word_bits=64;},v=>{v[0].observation.output="";}])
{const other=structuredClone(rows);edit(other);assert.throws(()=>checkPhpProofExecutions(which,other));}
}
});

/** @file Read actual package bytes for the three npm projects and their independent application-class peer. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash,parseHostPublic} from "../../src/analyze/host-records.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {readNpmGapReview} from "./candidate-npm-gap-projects.mjs";

export const gapProjects={
	Pulls: {name: "@example/pulls",profile: "javascript-wasm-sync-io-v1",binding: "223e658dfaf206801f398c25ef1dcec9d932216287f28e11822881d3ede7b908",ordinary: "2bc2123df73d0041ed1abaf18d7506de69a76535763c7eecd1d007e2de36eba5",reviewed: "fc5c1b2b004402fb586ce615cefb5d590dea7f26305c11b32fdfffb5e0cd5d94"}
	, Gauge: {name: "@example/gauge-records",profile: "javascript-wasm-host-io-v1",binding: "6ec6a51549f1666d6b2e1d4ace2c109489a53f371244aa37a6f01b1e021d584e",ordinary: "fbd3f2e44dd11fa2958968f59b8b8d2893c3b35cb86168fc73c086f4272fe2b6",reviewed: "2fc47ec1e5dd343966f75f45cc4388c6e887b8825dcac09f32eef5f9401c1e64"}
	, Inspector: {name: "@example/record-peer",profile: "javascript-wasm-host-io-v1",ordinary: "7e057389f4908cdcc205b7281693974096e963eab0f1df41adc327521b871d95"}
	, Workshop: {name: "@lean-bridge/workshop-host-example",profile: "javascript-wasm-threaded-task-v1",binding: "bebafb9abf612bfa84247352a72045aaea3e5a6fb1432084ceab5d82dd337c39",ordinary: "2147ec279ea193f896115b395cb13d94e01255c4fcd9d43182b7a46f2353acb4",reviewed: "b4808c77b9d6cfa68a3b0d0c7b7cbbf055b63f684731ac21b6b33d81d9585ca6"}
};
/**
 * Verify the released manifest, Wasm, declarations, compiler, author tree and pre-existing review.
 *
 * @param set - Original npm package set directory.
 * @param module - Author project; Inspector may only use its own ordinary input.
 * @param route - Ordinary or independently reviewed input.
 */
export async function inspectGapArchive(set,module,route)
{
	const p=gapProjects[module];assert.ok(p && ["ordinary","reviewed"].includes(route) && p[route]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(set,"package-set-receipt.json")});
	const app=receipt.packages.find(v=>v.role==="component"),rt=receipt.packages.find(v=>v.role==="runtime"),[profile]=receipt.profiles;assert.deepEqual([receipt.packages.length,receipt.profiles.length],[2,1]);
	assert.deepEqual([app.name,app.role,app.version,rt.name,rt.role,profile.id,receipt.source.treeSha256],[p.name,"component","1.0.0","@lean-bridge/runtime","runtime",p.profile,p[route]]);
	assert.deepEqual(app.requires,[{ecosystem: "npm",name: rt.name,version: rt.version}]);
	const unpack=async pkg=>{assert.equal(pkg.artifacts.length,1);const f=pkg.artifacts[0],bytes=await readFile(join(set,f.path));assert.equal(sha256(bytes),f.sha256);return readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 80<<20});};
	const comp=await unpack(app),runtime=await unpack(rt),irBytes=comp.get("metadata/binding-ir.json"),ir=parseHostPublic(irBytes.toString(),module!=="Pulls");
	const meta=JSON.parse(comp.get("metadata/compiler.json")),pkg=JSON.parse(comp.get("package.json")),sum=sha256(irBytes);
	assert.equal(irBytes.toString(),canonicalJson(ir));assert.equal(meta.sourceTreeSha256,p[route]);
	assert.deepEqual([pkg.name,pkg.dependencies,hostPublicHash(ir),pkg.leanBridge.runtimeIdentity],[p.name,{"@lean-bridge/runtime": rt.version},profile.bindingIrSha256,profile.runtimeIdentity]);
	assert.equal(pkg.leanBridge.bindingIrSha256,profile.bindingIrSha256);
	if(route==="ordinary")
	{
		assert.equal(meta.reviewedSourceSha256,null);assert.ok(!comp.has("metadata/review.binding-ir.json"));if(p.binding) assert.equal(sum,p.binding);
		else assert.deepEqual(ir.declarations.map(d=>d.source.declaration),["Inspector.increment"]);
	}
	else
	{
		const review=await readNpmGapReview(module);assert.deepEqual(irBytes,review);assert.deepEqual(comp.get("metadata/review.binding-ir.json"),review);assert.equal(meta.reviewedSourceSha256,sha256(review));
	}
	const wasm=(files,path)=>{const b=files.get(path);assert.ok(b?.length>8 && b.subarray(0,4).equals(Buffer.from([0,97,115,109])),path);return sha256(b);};
	const threaded=module==="Workshop";
	if(threaded)
	{
		const side=new WebAssembly.Module(comp.get("internal/component.wasm")),d=ir.declarations.find(x=>x.source.declaration==="Workshop.openCursor");
		assert.ok(WebAssembly.Module.imports(side).some(x=>x.name==="lean_bridge_wasm_task_subscribe_v1" && x.module==="env" && x.kind==="function"));
		assert.deepEqual([d.resultMode,d.result.type],["async-iterator",{kind: "named",id: "host:meter.Box"}]);
	}
	return {module,route,receipt: result.receiptSha256,tree: p[route],review: meta.reviewedSourceSha256,ir: sum,binding: profile.bindingIrSha256,compiler: meta.compilerSha256,extractor: meta.extractorSha256,declarations: sha256(comp.get("index.d.ts")),component: app.artifacts[0],runtime: rt.artifacts[0],runtimeIdentity: profile.runtimeIdentity,side: wasm(comp,"internal/component.wasm"),main: wasm(runtime,threaded?"internal/task.wasm":"internal/main.wasm"),broker: ["Gauge","Inspector"].includes(module)?wasm(comp,"internal/host-domain.wasm"):null};
}

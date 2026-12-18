/** @file Reconstruct the pthread component's public API and match it to the shipped Wasm pair. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr,parseBindingIr} from "../../src/binding-ir/canonical.mjs";
import {threadedHostSource} from "../../src/build/host-elaboration.mjs";
import {reconcileHostExports,taskWorkerInterface} from "../../src/analyze/host-export-model.mjs";
import {javaScriptTaskAbi} from "../../src/abi/javascript-wasm-tasks.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {workshopObjectContract,workshopReview} from "./candidate-workshop-objects.mjs";

export const workshopTrees={ordinary: "ca34b6232617025c0fdcdf33a71094d1948cfb7339394d7e1baaae52d74d518f",reviewed: "1121d33d05b0cc68d80a3bd867e672ba993813bd5b6c108ad55b2938cc366fdb"};
const profile="javascript-wasm-threaded-task-v1",moduleName="LeanBridge.Host.Javascript";
const json=(files,name)=>JSON.parse(files.get(name));
/**
 * Verify the whole runtime inventory, not just the main Wasm binary.
 *
 * @param files - Regular members of the authenticated runtime tarball.
 * @param rt - Runtime role from the verified handoff.
 */
export function verifyWorkshopRuntime(files,rt)
{
	const bytes=files.get("runtime-identity.json"),id=sha256(bytes),identity=json(files,"runtime-identity.json");
	assert.equal(bytes.toString(),canonicalJson(identity));assert.equal(rt.version,"0.0.0-task1.r"+id);
	assert.deepEqual([identity.schemaVersion,identity.metadata.name,identity.metadata.leanBridge],[1,"@lean-bridge/runtime",{profile,sharedRuntime: true}]);
	const paths=identity.files.map(x=>x.path);assert.deepEqual([...paths,"runtime-identity.json","package.json"].sort(),[...files.keys()].sort());
	for(const {path,sha256: digest} of identity.files) assert.equal(sha256(files.get(path)),digest,path);
	assert.deepEqual(json(files,"package.json"),{...identity.metadata,version: rt.version,leanBridge: {...identity.metadata.leanBridge,runtimeIdentity: id}});
	return id;
}
/**
 * Recompute the public IR from the compiler's actual Workshop interfaces; check every shared runtime file
 * and use the compiled side module's entry point to distinguish it from the runtime and other components.
 *
 * @param handoff - Original package-local receipt and its two archives.
 * @param release - Retained publisher release manifest, not itself evidence of a working installation.
 * @param route - Independently pinned author configuration.
 * @param hosts - Exact authored host declarations recovered from the source tree.
 */
export async function inspectWorkshopHandoff(handoff,release,route,hosts)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	const sourceTree=workshopTrees[route];assert.ok(sourceTree);assert.equal(receipt.source.treeSha256,sourceTree);
	assert.equal(result.archives,2);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
	const app=receipt.packages.find(p=>p.role==="component"),rt=receipt.packages.find(p=>p.role==="runtime");
	for(const p of receipt.packages) assert.deepEqual([p.profile,p.target,p.ecosystem,p.artifacts.length],[profile,"npm","npm",1]);
	assert.deepEqual([app.name,app.version,rt.name],["@lean-bridge/workshop-host-example","1.0.0","@lean-bridge/runtime"]);
	assert.deepEqual(app.requires,[{ecosystem: "npm",name: rt.name,version: rt.version}]);assert.deepEqual(rt.requires,[]);
	assert.deepEqual([release.source,release.packages,release.backend,release.profile],[receipt.source,receipt.packages,"pinned-author-sdk",profile]);
	const unpack=async p=>readClosedPackageTarGz(await readFile(join(handoff,p.artifacts[0].path)),{root: "package",maxInput: 16<<20,maxBytes: 32<<20});
	const a=await unpack(app),r=await unpack(rt),runtimeId=verifyWorkshopRuntime(r,rt);
	assert.deepEqual([app.runtimeIdentity,rt.runtimeIdentity,release.runtimeIdentity],[runtimeId,runtimeId,runtimeId]);
	const manifest=json(a,"package.json"),compiler=json(a,"metadata/compiler.json"),ir=json(a,"metadata/binding-ir.json");
	assert.deepEqual(manifest.dependencies,{[rt.name]: rt.version});assert.ok(!manifest.scripts);
	const review=route==="reviewed"?workshopReview:null;
	assert.equal(a.has("metadata/review.binding-ir.json"),Boolean(review));
	const text=review?a.get("metadata/review.binding-ir.json").toString():null;if(review) assert.equal(sha256(text),review);
	assert.deepEqual([compiler.reviewedSourceSha256,release.reviewedSourceSha256],[review,review]);
	assert.deepEqual([compiler.sourceTreeSha256,compiler.configurationSha256],[sourceTree,release.configurationSha256]);
	assert.deepEqual(a.get("metadata/host-imports.json"),hosts);const src=hosts.toString();
	const declarations=threadedHostSource({ir: parseBindingIr(src),hostImportsSource: src,hostImportsSourceSha256: sha256(src),generatedHostModule: moduleName},compiler);
	assert.deepEqual(compiler.metadata.leanResources??[],[]);
	const reconstructed=reconcileHostExports({ir: declarations,owned: [],component: receipt.component,selection: compiler.selection,metadata: compiler.metadata,review: review?{source: text}:null});
	assert.deepEqual(ir,reconstructed.api);const binding=hashBindingIr(ir),componentIdentity=manifest.leanBridge.componentIdentitySha256;
	const worker=taskWorkerInterface(ir,compiler),abi=javaScriptTaskAbi(worker,componentIdentity,declarations,false);
	assert.deepEqual([release.bindingIrSha256,release.componentIdentity],[abi.bindingIrSha256,componentIdentity]);
	assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: binding,runtimeIdentity: runtimeId}]);
	assert.deepEqual(manifest.leanBridge,{profile,component: ir.component.id,sharedRuntime: true,bindingIrSha256: binding,componentIdentitySha256: componentIdentity,runtimeIdentity: runtimeId});
	const side=a.get("internal/component.wasm"),main=r.get("internal/task.wasm"),core=sha256(side);
	const exported=WebAssembly.Module.exports(new WebAssembly.Module(side));
	assert.deepEqual(exported.filter(x=>x.name.startsWith("lb_js_task_")),[{name: abi.controlSymbol,kind: "function"}]);
	const imports=WebAssembly.Module.imports(new WebAssembly.Module(side));assert.ok(imports.some(x=>x.name==="lean_bridge_wasm_task_subscribe_v1" && x.kind==="function" && x.module==="env"));
	const descriptor={bindingIr: worker,bindingIrSha256: abi.bindingIrSha256,componentIdentity,integrity: core,hostImports: declarations};
	const loader='import {loadTaskComponent} from "@lean-bridge/runtime";\nexport const runtime=await loadTaskComponent({...'+canonicalJson(descriptor).trimEnd()+',sideModule:new URL("./component.wasm",import.meta.url)});\n';
	assert.equal(a.get("internal/runtime.mjs").toString(),loader);
	return {sourceTree,review,receipt: result.receiptSha256,binding,component: app.artifacts[0].sha256,runtime: rt.artifacts[0].sha256,runtimeIdentity: runtimeId,identity: componentIdentity,core,main: sha256(main),compiler: sha256(a.get("metadata/compiler.json")),publicIr: sha256(a.get("metadata/binding-ir.json")),declarations: sha256(a.get("index.d.ts")),contract: workshopObjectContract(ir)};
}

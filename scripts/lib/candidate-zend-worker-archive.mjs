/** @file Reconstruct the worker's Lean interface and check the implementation actually shipped in both ecosystems. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {javaScriptTaskAbi} from "../../src/abi/javascript-wasm-tasks.mjs";
import {reconcileHostExports,taskWorkerInterface} from "../../src/analyze/host-export-model.mjs";
import {hashBindingIr,parseBindingIr} from "../../src/binding-ir/canonical.mjs";
import {threadedHostSource} from "../../src/build/host-elaboration.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {verifyWorkshopRuntime} from "./candidate-workshop-handoff.mjs";
import {phpWorkerInterfaceSites} from "./candidate-php-worker-contract.mjs";

const profile="php-wasm-threaded-task-v1",box={kind: "named",id: "host:meter.Box"};
/**
 * Link the reported outcomes to actual identity, failure and cancellation checks in the frozen PHP programs.
 *
 * @param get - Read the named input from the candidate.
 */
export function zendWorkerCallerPins(get)
{
	const prefix="tests/fixtures/php-wasm-task-owner/",pins={
		"zend-installed.php": "39495dd7bf4efe7c2998c3a24b36b3e5d122b3bcfa032ddd506d77a2ba3eb6a6"
		, "zend-functions.php": "5ec234c3fe10d43e3784fb297fde92a614f3412b9204d916420b34de15b786f2"
		, "installed.mjs": "107b28c979947fc81d6c8b1484ec11c5b37d6bf4f37db15a6c9c96ed8b75bbc4"
		, "installed-realms.mjs": "2541dab75224e5b86c9be7c0bb84637d5bc5cdb3f218710388ea6636cbe9bb24"
		, "zend-trap.php": "da39424875aa1e04adbeada71ed65b0ba575d42893c9b8a51245807819a9dcf9"
		, "trap.mjs": "56e81b34272fedffb01f0862107b7219bf54c079206f8338d24351ab6fd0d22d"};
	for(const [p,h] of Object.entries(pins))assert.equal(sha256(get(prefix+p)),h,p);
	const php=get(prefix+"zend-installed.php").toString();
	for(const check of [
		"$api->same_box($a)===$a && $api->same_box($b)===$b"
		, "$peer->same_box($a)===$a"
		, "$input===$a && $input!==$b"

		, "$reply===$b && $reply!==$a"
		, "$job->await()===$b && $job->await()===$b"
		, "$v->value===$a"
		, "fn()=>$api->checked($b))->payload===$b"
		, "factory refused"
		, "worker failed"
		, "check($v===$a,'cursor identity')"
		, "->payload===$a,'typed cursor failure'"
		, "$weak->get()===null"
		, "fn()=>$stopped->await()"
		, "$survivor->await()->isEqualTo($max) && $peer->same_box($a)===$a"]) assert.ok(php.includes(check),check);
	return pins;
}
/**
 * Require the Zend-specific host identity and explicit leases on both sides of the retained callback.
 *
 * @param ir - Public binding IR for this author route.
 * @param e - Elaboration evidence from the Lean producer.
 */
export function zendWorkerSites(ir,e)
{
	assert.deepEqual([e.selection.phpWasmTaskObjects,e.selection.phpTaskCallbacks,e.selection.phpNativeTaskObjects,e.selection.phpWasmSyncObjects],[true,true,undefined,undefined]);
	const sites=phpWorkerInterfaceSites(ir,e);
	const cb=ir.types.find(t=>t.id==="bridge:Retained_host3_Box_to_host3_Box").callable;
	assert.deepEqual([cb.reentry,cb.selfDisposal,cb.resultMode],["same-agent","defer","value"]);
	const direct=ir.declarations.find(d=>d.source.declaration==="Workshop.sameBox");
	assert.deepEqual([direct.id,direct.resultMode,direct.parameters.length],["lean:Workshop.sameBox","value",1]);
	for(const v of [direct.parameters[0],direct.result,cb.parameters[0],cb.result])
	{
		assert.deepEqual([v.type,v.ownership,v.lifetime],[box,"lease",{scope: "explicit",anchor: null}]);
	}
	return {...sites,sameBox: {id: direct.id,mode: direct.resultMode,effect: direct.source.extensions["lean-lang.org/effect"]}};
}

/**
 * Authenticate all three archived roles without building or executing the package.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function inspectZendWorkerArchive(dir,route)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const {api,component,runtime}=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
	assert.ok(["ordinary","reviewed","peer"].includes(route));assert.equal(receipt.packages.length,3);
	const name=route==="peer"?"sidekick":"workshop";
	assert.deepEqual([component.name,component.version,api.name,api.version,runtime.name],["@example/php-"+name,"1.0.0","example/php-"+name,"1.0.0","@lean-bridge/runtime"]);
	const dep=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});
	assert.deepEqual(component.requires,[dep(runtime)]);assert.deepEqual(runtime.requires,[]);
	assert.deepEqual(api.requires,[dep(component),dep(runtime)]);
	for(const p of [api,component,runtime])assert.deepEqual([p.profile,p.target,p.ecosystem,p.artifacts.length],[profile,"php-wasm",p===api?"composer":"npm",1]);
	const read=p=>readFile(join(dir,p.artifacts[0].path)),unpack=b=>readClosedPackageTarGz(b,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
	const files=unpack(await read(component)),rt=unpack(await read(runtime)),comp=readClosedPackageZip(await read(api));
	const json=(m,p)=>JSON.parse(m.get(p)),id=verifyWorkshopRuntime(rt,runtime),pkg=json(files,"package.json"),composer=json(comp,"composer.json");
	assert.deepEqual([component.runtimeIdentity,runtime.runtimeIdentity,api.runtimeIdentity],[id,id,id]);
	assert.deepEqual(pkg.dependencies,{[runtime.name]: runtime.version});
	const ir=json(files,"metadata/binding-ir.json"),e=json(files,"metadata/compiler.json"),binding=hashBindingIr(ir);
	assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: binding,runtimeIdentity: id}]);
	const src=files.get("metadata/host-imports.json").toString(),review=route==="reviewed"?files.get("metadata/review.binding-ir.json").toString():null;
	assert.equal(files.has("metadata/review.binding-ir.json"),review!==null);
	if(review!==null) assert.equal(review,canonicalJson(ir));
	assert.deepEqual([e.sourceTreeSha256,e.reviewedSourceSha256,e.hostImportsSourceSha256],[receipt.source.treeSha256,review===null?null:sha256(review),sha256(src)]);
	const hosts=threadedHostSource({ir: parseBindingIr(src),hostImportsSource: src,hostImportsSourceSha256: sha256(src),generatedHostModule: "LeanBridge.Host.Php"},e,"php");
	assert.deepEqual(e.metadata.leanResources??[],[]);
	const reconstructed=reconcileHostExports({ir: hosts,owned: [],component: receipt.component,selection: e.selection,metadata: e.metadata,review: review?{source: review}:null});
	assert.deepEqual(ir,reconstructed.api);
	const identity=pkg.leanBridge.componentIdentitySha256,worker=taskWorkerInterface(ir,e),abi=javaScriptTaskAbi(worker,identity,hosts,true);
	assert.deepEqual(pkg.leanBridge,{profile,component: ir.component.id,sharedRuntime: true,bindingIrSha256: binding,componentIdentitySha256: identity,runtimeIdentity: id});
	const side=files.get("internal/component.wasm"),core=sha256(side),wasm=new WebAssembly.Module(side);
	assert.deepEqual(WebAssembly.Module.exports(wasm).filter(x=>x.name.startsWith("lb_js_task_")),[{name: abi.controlSymbol,kind: "function"}]);
	assert.ok(WebAssembly.Module.imports(wasm).some(x=>x.name==="lean_bridge_wasm_task_subscribe_v1" && x.kind==="function" && x.module==="env"));
	const descriptor={bindingIr: worker,bindingIrSha256: abi.bindingIrSha256,componentIdentity: identity,integrity: core,zendObjects: true,hostImports: hosts};
	assert.equal(files.get("internal/runtime.mjs").toString(),'import {loadTaskComponent} from "@lean-bridge/runtime";\nexport const runtime=await loadTaskComponent({...'+canonicalJson(descriptor).trimEnd()+',sideModule:new URL("./component.wasm",import.meta.url)});\n');
	assert.deepEqual(composer.extra["lean-bridge"],{profile,componentIdentity: identity,runtimeIdentity: id,npm: {name: component.name,version: component.version,coordinate: component.name+"@"+component.version},namespace: name==="workshop"?"LeanWorkshop":"LeanSidekick"});
	const php=[...comp].filter(([k])=>k.startsWith("src/"));assert.ok(php.some(([k])=>k==="src/BoundApi.php"));for(const [k,bytes] of php)assert.deepEqual(bytes,files.get("php/"+k));
	return {
		receipt: result.receiptSha256
		, tree: e.sourceTreeSha256
		, config: e.configurationSha256
		, review: e.reviewedSourceSha256
		, hosts: e.hostImportsSourceSha256
		, ir: sha256(files.get("metadata/binding-ir.json"))
		, compiler: sha256(files.get("metadata/compiler.json"))
		, binding
		, identity
		, runtime: id
		, core
		, sites: zendWorkerSites(ir,e)};
}

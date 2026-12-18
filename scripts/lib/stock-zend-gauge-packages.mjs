/** @file Reopen complete standalone PHP Gauge handoffs, reconstruct generated PHP interfaces and verify the true shared runtime. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {join} from "node:path";
import {readFile} from "node:fs/promises";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {readZendGaugeArchives,checkZendGaugeModel,zendGaugeInputPins,checkZendGaugeBuild} from "./repaired-zend-gauge-build.mjs";
import {readTrialJson as read,assertTrialNames} from "./candidate-trial-handoff.mjs";
import {repairedGaugeProducer} from "./stock-zend-gauge-origin.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: b.length,sha256: sha256(b)});

/**
 * Validate actual complete closed archive members without executing any code from an upload.
 *
 * @param handoff - Portable verified receipt, sidecar and exact three release archives.
 * @param route - Full original peer, ordinary or reviewed Workshop author.
 * @param inputs - Frozen original source/review and trusted selected SDK helpers.
 */
export async function inspectStockGaugeHandoff(handoff,route,inputs)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),files=["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))];await checkFinHandoffTree(handoff,files);const opened=await readZendGaugeArchives(handoff,receipt),{documents,inventory,packages,members}=opened,pin=zendGaugeInputPins().authors[route],contract=await checkZendGaugeModel(documents,route,pin.config,inputs),{assembleComponentNpmRuntime}=await inputs.load("src/release/component-npm-package.mjs"),{javascriptSharedRuntimeRequirement,assertOwnedJavaScriptRuntime}=await inputs.load("src/release/owned-javascript-npm-package.mjs"),{validateJavaScriptHostModules}=await inputs.load("src/abi/component-host-io.mjs"),mainModule=members.runtime.get("internal/main.mjs"),mainWasm=members.runtime.get("internal/main.wasm"),runtime=await assembleComponentNpmRuntime({mainModule,mainWasm,runtimeRequirement: javascriptSharedRuntimeRequirement});assert.deepEqual([...members.runtime.keys()].sort(),[...runtime.files.keys()].sort());for(const [path,bytes]of runtime.files)assert.deepEqual(members.runtime.get(path),Buffer.from(bytes),path);const binary=members.component.get("internal/component.wasm"),broker=members.component.get("internal/host-domain.wasm");assert.deepEqual([sha256(binary),sha256(broker)],[documents.build.componentIntegrity,documents.build.brokerIntegrity]);await validateJavaScriptHostModules(binary,broker,contract.abi);assertOwnedJavaScriptRuntime({mainModule,mainWasm,sideWasm: binary,privateAbi: contract.abi,hostBroker: broker});
	assert.deepEqual(receipt.component,documents.api.component);assert.deepEqual(receipt.source,{treeSha256: pin.tree});assert.deepEqual(receipt.profiles,[{id: "php-wasm-zend-host-io-v1",bindingIrSha256: contract.binding,runtimeIdentity: runtime.runtimeIdentity}]);assert.deepEqual(receipt.packages.map(p=>p.role),["api","component","runtime"]);const coordinates={},archives={},locks={};for(const p of receipt.packages)
	{
		const [a]=p.artifacts;assert.deepEqual([p.target,p.profile,p.runtimeIdentity,p.artifacts.length],["php-wasm","php-wasm-zend-host-io-v1",runtime.runtimeIdentity,1]);assert.deepEqual([packages[p.role].name,packages[p.role].version],[p.name,p.version]);coordinates[p.role]={name: p.name,version: p.version};archives[p.role]=a.sha256;const raw=await readFile(join(handoff,a.path));locks[p.role]=p.role==="api"?createHash("sha1").update(raw).digest("hex"):"sha512-"+createHash("sha512").update(raw).digest("base64");
	}assert.deepEqual(coordinates.component,pin.config.targets["php-wasm"].npm);assert.deepEqual(coordinates.api,pin.config.targets["php-wasm"].composer);assert.deepEqual(coordinates.runtime,{name: "@lean-bridge/runtime",version: runtime.version});assert.deepEqual(packages.component.dependencies,{"@lean-bridge/runtime": runtime.version});assert.deepEqual([packages.component.leanBridge.profile,packages.component.leanBridge.componentIdentitySha256,packages.component.leanBridge.bindingIrSha256,packages.component.leanBridge.runtimeIdentity],["php-wasm-zend-host-io-v1",contract.identity,contract.binding,runtime.runtimeIdentity]);
	const {generatePhpWasmTaskFiles}=await inputs.load("src/backends/php/php-wasm-task-files.mjs"),{phpTaskCoordinates}=await inputs.load("src/release/php-wasm-task-packages.mjs"),generated=await generatePhpWasmTaskFiles(documents.api,contract.identity,coordinates.api,documents.api,documents.hostImports,true);for(const [path,bytes]of Object.entries(generated.files))assert.deepEqual(members.component.get(path),Buffer.from(bytes),path);const sources=Object.keys(generated.php).filter(p=>p.startsWith("src/")).sort();assert.deepEqual([...members.api.keys()].filter(p=>p.startsWith("src/")).sort(),sources);for(const path of sources)assert.deepEqual(members.api.get(path),Buffer.from(generated.php[path]),path);const extra=packages.api.extra["lean-bridge"];assert.deepEqual([extra.componentIdentity,extra.runtimeIdentity,extra.npm],[contract.identity,runtime.runtimeIdentity,phpTaskCoordinates(documents.api,pin.config).npm]);assert.deepEqual(packages.api.require,{"brick/math": "1.0.0",php: ">=8.4 <8.5"});
	const assets=Object.fromEntries([["runtime",members.runtime,"internal/main.wasm"],["component",members.component,"internal/component.wasm"],["broker",members.component,"internal/host-domain.wasm"]].map(([role,fs,path])=>[role,{package: role==="runtime"?coordinates.runtime.name:coordinates.component.name,path,...identity(fs.get(path))}]));return {receipt,documents,inventory,packages,release: {receipt: result.receiptSha256,tree: pin.tree,archives,coordinates,locks,identity: contract.identity,binding: contract.binding,runtime: runtime.runtimeIdentity,site: contract.site,assets}};
}

/**
 * Preserve both actual original handoffs and their old observations without manufacturing missing old compiler returns or cache captures.
 *
 * @param root - Authenticated whole original producer archive.
 * @param route - Original peer, ordinary or reviewed author.
 * @param inputs - Frozen original SDK and independently accepted historical receipt.
 */
export async function openOriginalStockGauge(root,route,inputs)
{
	const history=inputs.history,comparison=await read(join(root,"comparison.json"));assert.equal(hash(comparison),history.comparison);assert.deepEqual(comparison.trials.first,comparison.trials.second);const cold=[],observations=[];for(const pass of ["first","second"])
	{
		const opened=await inspectStockGaugeHandoff(join(root,pass,route),route,inputs),old=history.independent.rows[route],claimed=comparison.trials[pass][route];assert.deepEqual([opened.release.receipt,opened.release.tree,opened.release.archives,opened.release.identity,opened.release.runtime,opened.release.binding,opened.release.site],[old.receipt,old.tree,old.archives,old.identity,old.runtime,old.binding,old.site]);assert.deepEqual([opened.release.assets.component.sha256,opened.release.assets.broker.sha256],[old.core,old.broker]);assert.equal(claimed.receipt,opened.release.receipt);assert.equal(claimed.tree,opened.release.tree);assert.deepEqual(claimed.archives,opened.receipt.packages.map(p=>({role: p.role,sha256: p.artifacts[0].sha256})));if(route!=="peer")
		{
			const installed=await read(join(root,pass,route+"-client.json")),ref=history.independent.applications[route];assert.equal(hash(installed),ref.report);assert.equal(claimed.installed,ref.report);assert.deepEqual({clients: installed.clients,runs: installed.runs,install: installed.install,report: hash(installed)},ref);observations.push({pass,installed});
		}cold.push({pass,...opened});
	}const strip=({pass,...v})=>{assert.ok(pass);return v;};assert.deepEqual(strip(cold[0]),strip(cold[1]));return {original: {cold,observations},release: cold[0].release};
}

/**
 * Require full actual repaired cold data, return, invocation roots and both real handoffs.
 *
 * @param root - Authenticated repaired upload for one complete author.
 * @param route - Peer, ordinary or reviewed author.
 * @param inputs - Frozen repaired source/model inputs.
 * @param origin - Terminal successful producer and its ordered actual build records.
 * @param roots - Global actual author/output identities from prior authors.
 */
export async function openRepairedStockGauge(root,route,inputs,origin,roots)
{
	await assertTrialNames(root,["group.json","first","second"]);const builds=[],handoffs=[];for(const pass of ["first","second"])
	{
		const dir=join(root,pass);await assertTrialNames(dir,["data.json","capture.json","returned.json","handoff"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json")),returned=await read(join(dir,"returned.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);await checkZendGaugeBuild(capture,data,inputs,roots);assert.deepEqual(returned,{...data.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),capture.output);const opened=await inspectStockGaugeHandoff(join(dir,"handoff"),route,inputs);assert.deepEqual({receipt: opened.receipt,documents: opened.documents,inventory: opened.inventory,packages: opened.packages},{receipt: data.receipt,documents: data.documents,inventory: data.inventory,packages: data.packages});builds.push({data,capture,returned});handoffs.push(opened);
	}assert.deepEqual(builds[0].data,builds[1].data);assert.deepEqual(handoffs[0],handoffs[1]);const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: repairedGaugeProducer.verifier,suite: "gauge",route,sources: {files: inputs.sources,codeTree: inputs.codeTree},trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});assert.deepEqual(group.trials.map(t=>t.data),origin.builds.gauge[route]);return {group,builds,release: handoffs[0].release};
}

/** @file Preserve the full owned Ticket API and authenticate genuine repaired wasm32 compiler invocations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {validateOwnedAggregateBindingIr} from "../../src/binding-ir/contract.mjs";
import {generateOwnedPhpWasmLeanAdapters} from "../../src/build/php-wasm-owned-model.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {zendTicketInputs} from "./candidate-zend-ticket-inputs.mjs";
import {zendCallbackRuntime as runtimeIdentity} from "./repaired-zend-callback-build.mjs";
const hash=v=>sha256(canonicalJson(v));
// The v4 owned-source reconciler treats effects as sets; preserve every effect while comparing its canonical order.
const effects=ir=>({...ir,declarations: ir.declarations.map(d=>({...d,effects: d.effects.toSorted()})),types: ir.types.map(t=>t.callable?{...t,callable: {...t.callable,effects: t.callable.effects.toSorted()}}:t)});
export const zendTicketInputHash="2b89c6c3e8258c09a7b6a3826a846b726a9fbd52099fc73961fd504187acae6b";
export const zendTicketCodeTree="592e2c58a15e2ee667f8977ec416eba51a43e42b1a330d50df01c0ee5555b147";
export const zendTicketRuntime=runtimeIdentity;
/** Read the actual original/repaired source and dependency captures, not an inferred compiler model. */
export function zendTicketInputPins()
{
	const raw=readFileSync(new URL("../../tests/fixtures/repaired-zend-ticket/inputs.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),zendTicketInputHash);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.product,product);return v;
}
/**
 * Check an actual complete original or repaired model against the same frozen author contract.
 *
 * @param model - Complete compiler model decoded from the shipped component archive.
 * @param route - Ordinary or independently reviewed author.
 * @param inputs - Frozen full author sources and independent review.
 */
export function checkZendTicketModel(model,route,inputs)
{
	const pin=zendTicketInputPins(),author=pin.authors[route];assert.ok(author);assert.deepEqual([model.schemaVersion,model.profile,model.pointerBits,model.bindingIr.schemaVersion],[7,"php-wasm-copied-v1",32,4]);validateOwnedAggregateBindingIr(inputs.review);validateOwnedAggregateBindingIr(model.bindingIr);assert.equal(reviewedContractDifference(effects(inputs.review),effects(model.bindingIr)),null);assert.deepEqual(model.exports.map(e=>e.name).sort(),inputs.review.declarations.map(d=>d.source.declaration).sort());inputs.checkPositions(model.bindingIr);generateOwnedPhpWasmLeanAdapters(model);const declaration=model.bindingIr.declarations.find(d=>d.source.declaration==="Owned.exchangeTicket"),callback=model.bindingIr.types.find(t=>t.id===declaration.parameters[1].type.id),selected=model.exports.filter(e=>e.bindingId===declaration.id);assert.equal(selected.length,1);assert.equal(selected[0].symbol,model.ownedGraph.symbols.exports[declaration.id]);assert.equal(model.bindingIrSha256,sha256(canonicalizeJsonValue(model.bindingIr)));assert.equal(model.sourceIdentity.exportConfigurationSource,canonicalJson(author.config));assert.equal(model.sourceIdentity.leanCommit,"f3b06c705e6c85f5314019d5d3baab0fec5b580c");assert.deepEqual(model.sourceIdentity.modules.map(m=>[m.module,m.source.sha256]),[["Owned",author.files["Owned.lean"]]]);assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[author.tree,author.configuration,author.review]);if(author.review)assert.deepEqual([model.sourceIdentity.reviewedBindingIr.path,model.sourceIdentity.reviewedBindingIr.source],["api.binding-ir.json",inputs.reviewRaw]);return {resource: "lean:Owned.Ticket",declaration: declaration.id,callback: callback.id,parameter: callback.callable.parameters[0],result: callback.callable.result,symbol: selected[0].symbol};
}
/**
 * Prepare both full original authors and real Lake snapshots without compiling Lean or native code.
 *
 * @param cwd - Actual current directory and immutable repaired compiler checkout.
 */
export async function repairedZendTicketInputs(cwd)
{
	const pin=zendTicketInputPins(),inputs=await zendTicketInputs(cwd,product);assert.deepEqual(inputs.sources,pin.sources);assert.equal(inputs.codeTree,zendTicketCodeTree);assert.equal(sha256(inputs.reviewRaw),pin.review);const prepareOriginal=inputs.prepare;
	/**
	 * Preserve exact actual configurations and dependency objects in each fresh author.
	 *
	 * @param route - Original ordinary or independently reviewed author.
	 */
	async function prepare(route)
	{
		const p=await prepareOriginal(route);try
		{
			const author=pin.authors[route];assert.deepEqual({tree: p.inventory.sourceTreeSha256,configuration: hash(p.configuration),snapshot: p.lakeSnapshot.sha256,review: route==="reviewed"?sha256(inputs.reviewRaw):null},{tree: author.tree,configuration: author.configuration,snapshot: author.snapshot,review: author.review});assert.deepEqual(p.configuration,author.config);return p;
		}catch(error)
		{await p.cleanup();throw error;}
	}
	/**
	 * Check the complete actual owned callback compiler contract before narrowing installed claims.
	 *
	 * @param model - Actual compiler model decoded from the shipped archive.
	 * @param route - Original ordinary or independently reviewed author.
	 */
	function checkModel(model,route)
	{
		return checkZendTicketModel(model,route,inputs);
	}const sources={product,codeTree: zendTicketCodeTree,inputs: zendTicketInputHash,files: inputs.sources,review: pin.review};return {...inputs,prepare,checkModel,sources};
}
/**
 * Bind full actual metadata, original source selection, archive roles and disjoint private roots.
 *
 * @param capture - Actual cold compiler invocation and returned-file identities.
 * @param data - Complete actual compiler JSON files.
 * @param inputs - Full independently reviewed source/model contract.
 * @param roots - Actual source/output identities from earlier invocations.
 */
export function checkZendTicketBuild(capture,data,inputs,roots)
{
	const {route,pass}=capture,pin=zendTicketInputPins().authors[route],{configuration,manifest,receipt,model,component,runtime,packageSet,inventory,metadata}=data;assert.ok(pin&&["first","second"].includes(pass));assert.equal(hash(configuration),pin.configuration);assert.equal(sha256(inputs.reviewRaw),zendTicketInputPins().review);inputs.checkModel(model,route);assert.equal(model.bindingIrSha256,sha256(canonicalizeJsonValue(model.bindingIr)));assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[pin.tree,pin.configuration,pin.review]);assert.equal(sha256(model.sourceIdentity.exportConfigurationSource),pin.configuration);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual([component.profile,component.pointerBits,component.modelSha256,component.metadataSha256,component.runtimeIdentity],["php-wasm-copied-v1",32,hash(model),hash(metadata),runtimeIdentity]);assert.equal(hash(runtime),runtimeIdentity);assert.deepEqual([inventory.schemaVersion,inventory.profile],[1,"php-wasm-copied-v1"]);assert.deepEqual(inventory.files[component.library],component.wasmLibrary);assert.deepEqual(receipt.profiles,[{id: manifest.profile,bindingIrSha256: model.bindingIrSha256,runtimeIdentity}]);assert.equal(receipt.source.treeSha256,pin.tree);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["api","component","runtime"]);assert.deepEqual(manifest,{schemaVersion: 1,profile: "php-wasm-copied-v1",component: model.component,runtimeIdentity,bindingIrSha256: model.bindingIrSha256,...pin.review?{reviewedBindingIrSha256: model.sourceIdentity.reviewedBindingIr.semanticSha256}:{},configurationSha256: pin.configuration,source: {treeSha256: pin.tree,lakeSnapshotSha256: pin.snapshot,toolchain: "leanprover/lean4:v4.32.2"},packageSet: "packages/php-wasm/php-wasm-package-set.json",packages: packageSet.archives.map(a=>({ecosystem: a.ecosystem,role: a.role,name: a.name,version: a.version,archive: a.archive,bytes: a.bytes,sha256: a.sha256,path: "packages/php-wasm/archives/"+a.archive}))});for(const p of receipt.packages)
	{
		const a=packageSet.archives.filter(a=>a.role===p.role);assert.equal(a.length,1);assert.deepEqual([p.target,p.runtimeIdentity,p.artifacts],["php-wasm",runtimeIdentity,[{path: "packages/php-wasm/archives/"+a[0].archive,bytes: a[0].bytes,sha256: a[0].sha256}]]);
	}assert.deepEqual(capture,{product,suite: "ticket",route,pass,author: capture.author,output: capture.output,targets: ["php-wasm"],cache: {policy: "off",directory: null},tree: pin.tree,snapshot: pin.snapshot,review: pin.review,configuration: pin.configuration,data: hash(data),manifest: hash(manifest),model: hash(model),component: hash(component),runtime: runtimeIdentity,receipt: hash(receipt),packageSet: hash(packageSet),archives: Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]))});for(const root of [capture.author,capture.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused owned Ticket compiler root");roots.add(root);}
}
/**
 * Check the actual forwarded snapshot, return value and written files before private cleanup.
 *
 * @param options - Actual disabled-cache compiler invocation, including the real Lake snapshot object.
 * @param built - Actual compiler return.
 * @param data - Full actual compiler JSON documents.
 * @param inputs - Independently pinned source/model contract.
 * @param route - Ordinary or independently reviewed author.
 * @param pass - First or second cold build.
 * @param roots - Previously used source/output identities.
 */
export async function captureZendTicketBuild(options,built,data,inputs,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=zendTicketInputPins().authors[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(built,{...data.manifest,output,targets: options.targets});for(const [path,value]of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"php-wasm-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"php-wasm/component/model.json"),data.model],[join(output,"php-wasm/component/php-wasm-component.json"),data.component],[join(output,"php-wasm/runtime/runtime.json"),data.runtime],[join(output,"packages/php-wasm/php-wasm-package-set.json"),data.packageSet],[join(output,"php-wasm/component/artifacts.json"),data.inventory],[join(output,"php-wasm/component/metadata.json"),data.metadata]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(pin.review)assert.equal(sha256(await readFile(join(author,"api.binding-ir.json"))),pin.review);const capture={product,suite: "ticket",route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: pin.review,configuration: hash(data.configuration),data: hash(data),manifest: hash(data.manifest),model: hash(data.model),component: hash(data.component),runtime: hash(data.runtime),receipt: hash(data.receipt),packageSet: hash(data.packageSet),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkZendTicketBuild(capture,data,inputs,roots);return capture;
}

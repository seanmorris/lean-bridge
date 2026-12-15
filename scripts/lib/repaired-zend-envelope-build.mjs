/** @file Preserve the full recursive Envelope API and authenticate genuine repaired wasm32 compiler invocations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {zendEnvelopeInputs} from "./candidate-zend-envelope-inputs.mjs";
import {envelopePins as zendEnvelopePins,checkEnvelope} from "./candidate-recursive-envelope.mjs";
import {zendCallbackRuntime as runtimeIdentity} from "./repaired-zend-callback-build.mjs";
const hash=v=>sha256(canonicalJson(v));
export const zendEnvelopeInputHash="746448014c7a43708ef4ef01a85c01d8e1d2ef4b88c050a87716313e04391845";
export const zendEnvelopeCodeTree="bb70b3fe3bf9e393a2cab4b9432a9dae5a22a8964844e4b1db113508ee4e1968";
export const zendEnvelopeRuntime=runtimeIdentity;
/** Read the actual original/repaired source and dependency captures, not an inferred compiler model. */
export function zendEnvelopeInputPins()
{
	const raw=readFileSync(new URL("../../tests/fixtures/repaired-zend-envelope/inputs.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),zendEnvelopeInputHash);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.product,product);return v;
}
/**
 * Check an actual complete original or repaired model against the same frozen author contract.
 *
 * @param model - Complete compiler model decoded from the shipped component archive.
 * @param route - Ordinary or independently reviewed author.
 * @param inputs - Frozen full author sources and independent review.
 */
export function checkZendEnvelopeModel(model,route,inputs)
{
	const pin=zendEnvelopeInputPins();assert.ok(Object.hasOwn(pin.authors,route));assert.deepEqual([model.schemaVersion,model.profile,model.pointerBits],[route==="reviewed-ir"?5:4,"php-wasm-copied-v1",32]);assert.equal(reviewedContractDifference(inputs.review,model.bindingIr),null);assert.deepEqual(model.exports.map(e=>e.name).sort(),inputs.review.declarations.map(d=>d.source.declaration).sort());const sites=checkEnvelope(model.bindingIr),site=sites[0],selected=model.exports.filter(e=>e.bindingId===site.declaration),abi=model.copiedGraph.exports.filter(e=>e.bindingId===site.declaration),record={kind: "named",id: site.record};assert.equal(selected.length,1);assert.equal(abi.length,1);assert.deepEqual([abi[0].parameters,abi[0].result],[[record],record]);assert.equal(selected[0].symbol,abi[0].symbol+"_lean");assert.equal(model.sourceIdentity.exportConfigurationSource,canonicalJson(inputs.config(route)));assert.equal(model.sourceIdentity.leanCommit,"f3b06c705e6c85f5314019d5d3baab0fec5b580c");assert.deepEqual(model.sourceIdentity.modules.filter(m=>m.module==="Recursive").map(m=>m.source.sha256),[pin.sources["generated:Recursive.lean"]]);return {sites,symbol: selected[0].symbol};
}
/**
 * Prepare both full original authors and real Lake snapshots without compiling Lean or native code.
 *
 * @param cwd - Actual current directory and immutable repaired compiler checkout.
 */
export async function repairedZendEnvelopeInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const pin=zendEnvelopeInputPins(),inputs=await zendEnvelopeInputs(cwd,product);assert.deepEqual(inputs.sources,pin.sources);assert.equal(hash(inputs.review),pin.review);assert.equal(sha256(execFileSync("git",["ls-tree","-r","HEAD","--","src","schemas","config","tests/helpers","tests/fixtures/onboarding/npm-recursive","scripts/bootstrap-php-wasm-ci.sh","package-lock.json","LICENSE"],{cwd})),zendEnvelopeCodeTree);const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");
	/**
	 * Preserve all eighteen exports, generated source, independent review and public callers.
	 *
	 * @param route - Ordinary source or independently reviewed author.
	 */
	async function prepare(route)
	{
		assert.ok(Object.hasOwn(pin.authors,route));const temporary=await mkdtemp(join(tmpdir(),"lb-zend-envelope-author-"));try
		{
			const projectRoot=join(temporary,"author"),configuration=await inputs.configure(projectRoot,route),tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256,lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.deepEqual({tree,configuration: hash(configuration),snapshot: lakeSnapshot.sha256,review: route==="reviewed-ir"?hash(inputs.review):null},pin.authors[route]);return {temporary,projectRoot,configuration,lakeSnapshot,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(error)
		{await rm(temporary,{recursive: true});throw error;}
	}
	/**
	 * Check the full compiler/review contract and every selected constructor before narrowing any installed claim.
	 *
	 * @param model - Complete actual shipped wasm32 model.
	 * @param route - Original ordinary or independently reviewed author.
	 */
	function checkModel(model,route)
	{
		return checkZendEnvelopeModel(model,route,inputs);
	}const sources={product,codeTree: zendEnvelopeCodeTree,inputs: zendEnvelopeInputHash,files: inputs.sources,review: pin.review};return {...inputs,prepare,checkModel,sources};
}
/**
 * Bind full actual metadata, original source selection, archive roles and disjoint private roots.
 *
 * @param capture - Actual cold compiler invocation and returned-file identities.
 * @param data - Complete actual compiler JSON files.
 * @param inputs - Full independently reviewed source/model contract.
 * @param roots - Actual source/output identities from earlier invocations.
 */
export function checkZendEnvelopeBuild(capture,data,inputs,roots)
{
	const {route,pass}=capture,pin=zendEnvelopeInputPins().authors[route],{configuration,manifest,receipt,model,component,runtime,packageSet,inventory,metadata}=data;assert.ok(pin&&["first","second"].includes(pass));assert.equal(hash(configuration),pin.configuration);assert.equal(hash(inputs.review),zendEnvelopePins.review);inputs.checkModel(model,route);assert.equal(model.bindingIrSha256,hashBindingIr(model.bindingIr));assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[pin.tree,pin.configuration,pin.review]);assert.equal(sha256(model.sourceIdentity.exportConfigurationSource),pin.configuration);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual([component.profile,component.pointerBits,component.modelSha256,component.metadataSha256,component.runtimeIdentity],["php-wasm-copied-v1",32,hash(model),hash(metadata),runtimeIdentity]);assert.equal(hash(runtime),runtimeIdentity);assert.deepEqual([inventory.schemaVersion,inventory.profile],[1,"php-wasm-copied-v1"]);assert.deepEqual(inventory.files[component.library],component.wasmLibrary);assert.deepEqual(receipt.profiles,[{id: manifest.profile,bindingIrSha256: model.bindingIrSha256,runtimeIdentity}]);assert.equal(receipt.source.treeSha256,pin.tree);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["api","component","runtime"]);assert.deepEqual(manifest,{schemaVersion: 1,profile: "php-wasm-copied-v1",component: model.component,runtimeIdentity,bindingIrSha256: model.bindingIrSha256,...pin.review?{reviewedBindingIrSha256: model.sourceIdentity.reviewedBindingIr.semanticSha256}:{},configurationSha256: pin.configuration,source: {treeSha256: pin.tree,lakeSnapshotSha256: pin.snapshot,toolchain: "leanprover/lean4:v4.32.2"},packageSet: "packages/php-wasm/php-wasm-package-set.json",packages: packageSet.archives.map(a=>({ecosystem: a.ecosystem,role: a.role,name: a.name,version: a.version,archive: a.archive,bytes: a.bytes,sha256: a.sha256,path: "packages/php-wasm/archives/"+a.archive}))});for(const p of receipt.packages)
	{
		const a=packageSet.archives.filter(a=>a.role===p.role);assert.equal(a.length,1);assert.deepEqual([p.target,p.runtimeIdentity,p.artifacts],["php-wasm",runtimeIdentity,[{path: "packages/php-wasm/archives/"+a[0].archive,bytes: a[0].bytes,sha256: a[0].sha256}]]);
	}assert.deepEqual(capture,{product,suite: "envelope",route,pass,author: capture.author,output: capture.output,targets: ["php-wasm"],cache: {policy: "off",directory: null},tree: pin.tree,snapshot: pin.snapshot,review: pin.review,configuration: pin.configuration,data: hash(data),manifest: hash(manifest),model: hash(model),component: hash(component),runtime: runtimeIdentity,receipt: hash(receipt),packageSet: hash(packageSet),archives: Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]))});for(const root of [capture.author,capture.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused recursive Envelope compiler root");roots.add(root);}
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
export async function captureZendEnvelopeBuild(options,built,data,inputs,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=zendEnvelopeInputPins().authors[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(built,{...data.manifest,output,targets: options.targets});for(const [path,value]of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"php-wasm-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"php-wasm/component/model.json"),data.model],[join(output,"php-wasm/component/php-wasm-component.json"),data.component],[join(output,"php-wasm/runtime/runtime.json"),data.runtime],[join(output,"packages/php-wasm/php-wasm-package-set.json"),data.packageSet],[join(output,"php-wasm/component/artifacts.json"),data.inventory],[join(output,"php-wasm/component/metadata.json"),data.metadata]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(pin.review)assert.equal(sha256(await readFile(join(author,"reviewed.binding-ir.json"))),pin.review);const capture={product,suite: "envelope",route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: pin.review,configuration: hash(data.configuration),data: hash(data),manifest: hash(data.manifest),model: hash(data.model),component: hash(data.component),runtime: hash(data.runtime),receipt: hash(data.receipt),packageSet: hash(data.packageSet),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkZendEnvelopeBuild(capture,data,inputs,roots);return capture;
}

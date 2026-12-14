/** @file Preserve complete original PHP-Wasm callback authors and capture actual uncached wasm32 compiler invocations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {zendCallbackInputs,zendCallbackPins,zendCallbackInstallSources} from "./candidate-zend-refined-callbacks.mjs";
import {checkZendTileFieldModel} from "./candidate-zend-tile-field.mjs";
const hash=v=>sha256(canonicalJson(v));
export const zendCallbackInputsHash="f93a5f1790052ae788865ed07df33d37417f7367eebac3dd37e8ee7d27f65215";
export const zendCallbackCodeTree="3cfee7f1afe358f0b1e76445570065b413fe54334da4ce5b1d08bacb911697f1";
export const zendCallbackRuntime="36241aa79aea5270c22a19cbcd68212eb0edd5a76cbeaa5f6d33d1335ee87242";
export const zendCallbackSourceRecipes={fin: "044aaa30eae7a8f2bf3ce816142debe8da737ab979b6b16c8e37da9e249636ab",subtype: "d607635329e9bfc0be5125eed6a574afd4242c16c2d1079a11ac463147dcf28f"};
/** Read the actual independently inspected original/repaired source trees and dependency captures. */
export function zendCallbackInputPins()
{
	const raw=readFileSync(new URL("../../tests/fixtures/repaired-zend-callbacks/inputs.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),zendCallbackInputsHash);assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.product,product);return r.suites;
}
/**
 * Prepare the original complete selections and actual Lake snapshots without compiling Lean or native code.
 *
 * @param cwd - Clean immutable repaired compiler checkout, also the actual current directory.
 * @param suite - Fin callback/Tile fields or directional Subtype callbacks.
 */
export async function repairedZendCallbackInputs(cwd,suite)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const pin=zendCallbackInputPins()[suite];assert.ok(pin);const inputs=await zendCallbackInputs(cwd,suite,product);assert.deepEqual(inputs.sources,pin.sources);assert.equal(hash(inputs.sources),zendCallbackInstallSources[suite]);assert.equal(sha256(execFileSync("git",["ls-tree","-r","HEAD","--","src","schemas","config","tests/helpers","tests/fixtures/onboarding/reviewed-callback-fin","tests/fixtures/onboarding/callback-subtypes","tests/fixtures/reviewed-callback-fin-consumers/php-wasm.php","tests/fixtures/callback-subtype-consumers/php-wasm.php","tests/fixtures/php-wasm-callback-entry","scripts/bootstrap-php-wasm-ci.sh","package-lock.json","LICENSE"],{cwd})),zendCallbackCodeTree);const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");
	/**
	 * Preserve the independent review and every public/boundary caller while creating a new private author.
	 *
	 * @param route - Original ordinary or independently reviewed author.
	 */
	async function prepare(route)
	{
		assert.ok(Object.hasOwn(pin.authors,route));const temporary=await mkdtemp(join(tmpdir(),"lb-zend-callback-author-"));try
		{
			const projectRoot=join(temporary,"author"),configuration=await inputs.configure(projectRoot,route),tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256,lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.deepEqual({tree,configuration: hash(configuration),snapshot: lakeSnapshot.sha256,review: route==="reviewed-ir"?hash(inputs.review):null},pin.authors[route]);return {temporary,projectRoot,configuration,lakeSnapshot,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(error)
		{await rm(temporary,{recursive: true});throw error;}
	}const sources={product,codeTree: zendCallbackCodeTree,inputs: zendCallbackInputsHash,suite,files: inputs.sources,review: pin.review};assert.equal(hash(sources),zendCallbackSourceRecipes[suite]);return {...inputs,prepare,sources};
}
/**
 * Check full actual wasm32 compiler/model/package metadata and disjoint source/output roots.
 *
 * @param capture - Actual invocation and return/file identities.
 * @param data - Complete actual compiler JSON files, not a hand-built model.
 * @param inputs - Independently pinned original source, review and complete model checks.
 * @param roots - Previously used private compiler source/output roots.
 */
export function checkZendCallbackBuild(capture,data,inputs,roots)
{
	const {suite,route,pass}=capture,pin=zendCallbackInputPins()[suite].authors[route],{configuration,manifest,receipt,model,component,runtime,packageSet,inventory,metadata}=data;assert.ok(["fin","subtype"].includes(suite)&&["first","second"].includes(pass));assert.equal(hash(configuration),pin.configuration);assert.equal(hash(inputs.review),zendCallbackPins[suite].review);inputs.checkModel(model,route);if(suite==="fin")checkZendTileFieldModel(model);assert.equal(model.bindingIrSha256,hashBindingIr(model.bindingIr));assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[pin.tree,pin.configuration,pin.review]);assert.equal(sha256(model.sourceIdentity.exportConfigurationSource),pin.configuration);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual([component.profile,component.pointerBits,component.modelSha256,component.metadataSha256,component.runtimeIdentity],["php-wasm-copied-v1",32,hash(model),hash(metadata),zendCallbackRuntime]);assert.equal(hash(runtime),zendCallbackRuntime);assert.deepEqual([inventory.schemaVersion,inventory.profile],[1,"php-wasm-copied-v1"]);assert.deepEqual(inventory.files[component.library],component.wasmLibrary);assert.deepEqual(receipt.profiles,[{id: manifest.profile,bindingIrSha256: model.bindingIrSha256,runtimeIdentity: zendCallbackRuntime}]);assert.equal(receipt.source.treeSha256,pin.tree);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["api","component","runtime"]);assert.deepEqual(manifest,{schemaVersion: 1,profile: "php-wasm-copied-v1",component: model.component,runtimeIdentity: zendCallbackRuntime,bindingIrSha256: model.bindingIrSha256,...pin.review?{reviewedBindingIrSha256: model.sourceIdentity.reviewedBindingIr.semanticSha256}:{},configurationSha256: pin.configuration,source: {treeSha256: pin.tree,lakeSnapshotSha256: pin.snapshot,toolchain: "leanprover/lean4:v4.32.2"},packageSet: "packages/php-wasm/php-wasm-package-set.json",packages: packageSet.archives.map(a=>({ecosystem: a.ecosystem,role: a.role,name: a.name,version: a.version,archive: a.archive,bytes: a.bytes,sha256: a.sha256,path: "packages/php-wasm/archives/"+a.archive}))});for(const p of receipt.packages)
	{
		const a=packageSet.archives.filter(a=>a.role===p.role);assert.equal(a.length,1);assert.deepEqual([p.target,p.runtimeIdentity,p.artifacts],["php-wasm",zendCallbackRuntime,[{path: "packages/php-wasm/archives/"+a[0].archive,bytes: a[0].bytes,sha256: a[0].sha256}]]);
	}assert.deepEqual(capture,{product,suite,route,pass,author: capture.author,output: capture.output,targets: ["php-wasm"],cache: {policy: "off",directory: null},tree: pin.tree,snapshot: pin.snapshot,review: pin.review,configuration: pin.configuration,data: hash(data),manifest: hash(manifest),model: hash(model),component: hash(component),runtime: zendCallbackRuntime,receipt: hash(receipt),packageSet: hash(packageSet),archives: Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]))});for(const root of [capture.author,capture.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused PHP-Wasm callback compiler root");roots.add(root);}
}
/**
 * Join the actual forwarded snapshot, compiler return and all written compiler files before any private cleanup.
 *
 * @param options - Actual disabled-cache compiler invocation.
 * @param built - Actual compiler return value.
 * @param data - Complete actual compiler and package files.
 * @param inputs - Independently pinned full original author/model contract.
 * @param suite - Fin or Subtype callbacks.
 * @param route - Ordinary or independently reviewed author.
 * @param pass - First or second cold build.
 * @param roots - Previously used compiler source/output roots.
 */
export async function captureZendCallbackBuild(options,built,data,inputs,suite,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=zendCallbackInputPins()[suite].authors[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(built,{...data.manifest,output,targets: options.targets});for(const [path,value]of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"php-wasm-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"php-wasm/component/model.json"),data.model],[join(output,"php-wasm/component/php-wasm-component.json"),data.component],[join(output,"php-wasm/runtime/runtime.json"),data.runtime],[join(output,"packages/php-wasm/php-wasm-package-set.json"),data.packageSet],[join(output,"php-wasm/component/artifacts.json"),data.inventory],[join(output,"php-wasm/component/metadata.json"),data.metadata]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(pin.review)assert.equal(sha256(await readFile(join(author,"api.binding-ir.json"))),pin.review);const capture={product,suite,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: pin.review,configuration: hash(data.configuration),data: hash(data),manifest: hash(data.manifest),model: hash(data.model),component: hash(data.component),runtime: hash(data.runtime),receipt: hash(data.receipt),packageSet: hash(data.packageSet),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkZendCallbackBuild(capture,data,inputs,roots);return capture;
}

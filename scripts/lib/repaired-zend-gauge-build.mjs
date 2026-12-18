/** @file Check complete standalone Gauge/Workshop and Sidekick compiler evidence against actual frozen authors. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {zendGaugeInputs,zendGaugeAuthors} from "./candidate-zend-gauge-inputs.mjs";
import {gaugeReview,gaugeFieldContract} from "./candidate-zend-gauge-archive.mjs";
export const zendGaugeInputHash="54eb4d9e13fc10b60bf8620cd3ead6f0b091138ec1bb31e4fc658d71794e0cba";
export const zendGaugeCodeTree="6f5d22d34f6912b9c23721f61130c5821ce9563de7faf684a25b372ee3bb2bf4";
const hash=v=>sha256(canonicalJson(v));
/** Read actual source/configuration/dependency captures rather than a guessed standalone ABI. */
export function zendGaugeInputPins()
{
	const raw=readFileSync(new URL("../../tests/fixtures/repaired-zend-gauge/inputs.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),zendGaugeInputHash);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.product,product);assert.equal(v.codeTree,zendGaugeCodeTree);return v;
}
/**
 * Require the actual original peer and both full Workshop authors with genuine dependency snapshot objects.
 *
 * @param cwd - Clean immutable repaired SDK checkout and actual current directory.
 */
export async function repairedZendGaugeInputs(cwd)
{
	const inputs=await zendGaugeInputs(cwd,product),pin=zendGaugeInputPins();assert.deepEqual(inputs.sources,pin.sources);assert.equal(inputs.codeTree,zendGaugeCodeTree);
	/**
	 * Preserve all original generated files as well as source-tree, configuration and actual snapshot identities.
	 *
	 * @param route - Peer, ordinary or independently reviewed Workshop.
	 */
	async function prepare(route)
	{
		const p=await inputs.prepare(route);try
		{
			const {nativeArtifactPaths}=await inputs.load("src/build/native-artifacts.mjs"),files={};for(const path of await nativeArtifactPaths(p.projectRoot))files[path]=sha256(await readFile(join(p.projectRoot,path)));assert.deepEqual({tree: p.inventory.sourceTreeSha256,configuration: hash(p.configuration),config: p.configuration,snapshot: p.lakeSnapshot.sha256,review: route==="reviewed"?gaugeReview:null,files},pin.authors[route]);return p;
		}catch(error)
		{await p.cleanup();throw error;}
	}return {...inputs,prepare};
}

/**
 * Reconcile the entire actual PHP public model with the real compiler selection, source imports and independent review.
 * This is an archive inspection, not an installed execution or a newly invented compiler model.
 *
 * @param documents - Actual shipped API, compiler evidence, wasm-build metadata and host-import JSON.
 * @param route - Peer, ordinary or reviewed original author.
 * @param configuration - Exact original generated source configuration.
 * @param inputs - Frozen author and trusted compiler-analysis helpers.
 */
export async function checkZendGaugeModel(documents,route,configuration,inputs)
{
	assert.ok(zendGaugeAuthors.includes(route));
	const {api,evidence,build,hostImports}=documents,pin=zendGaugeInputPins().authors[route];
	const {reconcileHostExports}=await inputs.load("src/analyze/host-export-model.mjs");
	const {javaScriptHostBuildIdentity}=await inputs.load("src/build/javascript-wasm-host-component.mjs");
	const {javaScriptHostIOAbi}=await inputs.load("src/abi/component-host-io.mjs");
	const exports=(route==="reviewed"?inputs.review.declarations.map(d=>d.source.declaration):configuration.exports).toSorted();
	assert.deepEqual(api.component,route==="peer"?{id: "sidekick@1.0.0",name: "sidekick",version: "1.0.0"}:inputs.review.component);
	assert.equal(hash(configuration),pin.configuration);
	assert.deepEqual([evidence.sourceTreeSha256,evidence.configurationSha256,evidence.reviewedSourceSha256],[pin.tree,pin.configuration,pin.review]);
	assert.deepEqual(evidence.selection.exports,exports);assert.equal(exports.length,route==="peer"?11:16);
	assert.equal(evidence.selection.phpWasmSyncObjects,true);assert.equal(evidence.selection.hostModule,"LeanBridge.Host.Php");
	assert.equal(evidence.hostImportsSourceSha256,pin.files[configuration.hostImports]);assert.equal(hash(hostImports),pin.files[configuration.hostImports]);
	assert.equal(evidence.lake.snapshotSha256,pin.snapshot);
	assert.deepEqual(evidence.lake.resolution.modules.map(m=>m.module).sort(),[...configuration.modules].sort());
	for(const m of evidence.lake.resolution.modules)assert.equal(m.source.sha256,pin.files[m.module.replaceAll(".","/")+".lean"]);
	const reconstructed=reconcileHostExports({ir: hostImports,component: api.component,selection: evidence.selection,metadata: evidence.metadata,owned: [],...route==="reviewed"?{review: {source: inputs.reviewRaw.toString()}}:{}}).api;
	assert.deepEqual(api,reconstructed);
	const identity=javaScriptHostBuildIdentity({api,ir: hostImports,evidence,compiler: build.compiler,inputs: build.inputs}),abi=javaScriptHostIOAbi(api,hostImports,identity,true);
	assert.equal(build.componentIdentity,identity);assert.equal(abi.bindingIrSha256,hostPublicHash(api));
	const site=route==="peer"?null:gaugeFieldContract(api);if(route==="peer")assert.ok(!api.types.some(t=>t.id==="lean:Gauge.Pair"));
	return {identity,binding: abi.bindingIrSha256,site,abi};
}

/**
 * Decode actual receipt-named archives without treating this read as validation or installed evidence.
 *
 * @param root - Actual compiler output or retained portable handoff.
 * @param receipt - Actual validated outer package-set receipt.
 */
export async function readZendGaugeArchives(root,receipt)
{
	const members={},inventory={},packages={};for(const pkg of receipt.packages)
	{
		assert.equal(pkg.artifacts.length,1);const [a]=pkg.artifacts,raw=await readFile(join(root,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);const files=pkg.role==="api"?readClosedPackageZip(raw):readClosedPackageTarGz(raw,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});members[pkg.role]=files;inventory[pkg.role]=Object.fromEntries([...files].map(([p,b])=>[p,{bytes: b.length,sha256: sha256(b)}]));packages[pkg.role]=JSON.parse(files.get(pkg.role==="api"?"composer.json":"package.json"));
	}const documents=Object.fromEntries(Object.entries({api: "metadata/binding-ir.json",evidence: "metadata/compiler.json",build: "metadata/wasm-build.json",hostImports: "metadata/host-imports.json"}).map(([key,path])=>[key,JSON.parse(members.component.get(path))]));return {members,documents,inventory,packages};
}

/**
 * Preserve the packager's runtime/component/API ordering without confusing it with the normalized receipt ordering.
 *
 * @param child - Actual normalized child package-set receipt.
 */
export function zendGaugeReturnedPackages(child)
{
	assert.deepEqual(child.packages.map(p=>p.role),["api","component","runtime"]);const roles=Object.fromEntries(child.packages.map(p=>[p.role,p])),ref=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});assert.deepEqual(roles.runtime.requires,[]);assert.deepEqual(roles.component.requires,[ref(roles.runtime)]);assert.deepEqual(roles.api.requires,[ref(roles.component),ref(roles.runtime)]);return [roles.runtime,roles.component,{...roles.api,requires: [ref(roles.runtime),ref(roles.component)]}];
}

/**
 * Join actual cold compiler files and the public return to the independently reviewed full source and all three archives.
 *
 * @param capture - Actual cache, snapshot and private source/output invocation identities.
 * @param data - Complete actual compiler and package JSON documents plus archive inventories.
 * @param inputs - Frozen full author inputs and trusted ABI checker.
 * @param roots - Previously used actual author/output identities.
 */
export async function checkZendGaugeBuild(capture,data,inputs,roots)
{
	const {route,pass}=capture,pin=zendGaugeInputPins().authors[route];assert.ok(pin&&["first","second"].includes(pass));const {configuration,manifest,receipt,packageReceipt,documents,inventory,packages}=data,contract=await checkZendGaugeModel(documents,route,configuration,inputs),runtime=packages.runtime.leanBridge.runtimeIdentity,component=documents.api.component;
	for(const [key,path]of Object.entries({api: "metadata/binding-ir.json",evidence: "metadata/compiler.json",build: "metadata/wasm-build.json",hostImports: "metadata/host-imports.json"}))
	{const raw=Buffer.from(canonicalJson(documents[key]));assert.deepEqual(inventory.component[path],{bytes: raw.length,sha256: sha256(raw)});}for(const [role,value]of Object.entries(packages))
	{const raw=Buffer.from(canonicalJson(value));assert.deepEqual(inventory[role][role==="api"?"composer.json":"package.json"],{bytes: raw.length,sha256: sha256(raw)});}if(pin.review)assert.deepEqual(inventory.component["metadata/review.binding-ir.json"],{bytes: inputs.reviewRaw.length,sha256: pin.review});else assert.equal(inventory.component["metadata/review.binding-ir.json"],undefined);
	assert.deepEqual(receipt.component,component);assert.deepEqual(packageReceipt.component,component);assert.deepEqual([receipt.source,packageReceipt.source],[{treeSha256: pin.tree},{treeSha256: pin.tree}]);assert.deepEqual(receipt.profiles,[{id: "php-wasm-zend-host-io-v1",bindingIrSha256: contract.binding,runtimeIdentity: runtime}]);assert.deepEqual(packageReceipt.profiles,receipt.profiles);
	const byRole=rows=>Object.fromEntries(rows.map(p=>[p.role,p]));assert.deepEqual(Object.keys(byRole(receipt.packages)).sort(),["api","component","runtime"]);assert.equal(receipt.packages.length,3);assert.equal(packageReceipt.packages.length,3);assert.equal(manifest.packages.length,3);
	assert.deepEqual(receipt.packages.map(p=>p.role),["api","component","runtime"]);assert.deepEqual(manifest.packages,zendGaugeReturnedPackages(packageReceipt));
	for(const pkg of receipt.packages)
	{
		const [a]=pkg.artifacts,child=byRole(packageReceipt.packages)[pkg.role];assert.deepEqual([pkg.target,pkg.profile,pkg.runtimeIdentity],["php-wasm","php-wasm-zend-host-io-v1",runtime]);assert.deepEqual(pkg,{...child,artifacts: child.artifacts.map(a=>({...a,path: "packages/php-wasm/"+a.path}))});assert.deepEqual([packages[pkg.role].name,packages[pkg.role].version],[pkg.name,pkg.version]);assert.deepEqual(a,{path: "packages/php-wasm/"+child.artifacts[0].path,bytes: child.artifacts[0].bytes,sha256: child.artifacts[0].sha256});
	}assert.deepEqual([packages.component.name,packages.api.name],[configuration.targets["php-wasm"].npm.name,configuration.targets["php-wasm"].composer.name]);assert.equal(packages.runtime.name,"@lean-bridge/runtime");assert.equal(packages.runtime.version,"0.0.0-abi2."+runtime);assert.deepEqual(packages.component.dependencies,{"@lean-bridge/runtime": packages.runtime.version});assert.deepEqual(packages.runtime.dependencies??{},{});assert.deepEqual([packages.component.leanBridge.bindingIrSha256,packages.component.leanBridge.componentIdentitySha256,packages.component.leanBridge.runtimeIdentity],[contract.binding,contract.identity,runtime]);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: "php-wasm-zend-host-io-v1",backend: "pinned-author-sdk",component,configurationSha256: pin.configuration,bindingIrSha256: contract.binding,componentIdentity: contract.identity,runtimeIdentity: runtime,source: receipt.source,lakeSnapshotSha256: pin.snapshot,reviewedSourceSha256: pin.review,packages: manifest.packages,packageSet: "packages/php-wasm/package-set-receipt.json"});
	assert.deepEqual([inventory.component["internal/component.wasm"].sha256,inventory.component["internal/host-domain.wasm"].sha256],[documents.build.componentIntegrity,documents.build.brokerIntegrity]);
	assert.deepEqual(capture,{product,suite: "gauge",route,pass,author: capture.author,output: capture.output,targets: ["php-wasm"],cache: {policy: "off",directory: null},snapshot: pin.snapshot,tree: pin.tree,configuration: pin.configuration,review: pin.review,data: hash(data),manifest: hash(manifest),receipt: hash(receipt),binding: contract.binding,component: contract.identity,runtime,archives: Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]))});
	for(const root of [capture.author,capture.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused standalone Gauge compiler root");roots.add(root);}return contract;
}

/**
 * Bind actual source files, forwarded snapshot object, compiler return and written manifests before cleanup.
 *
 * @param options - Real cache-disabled canonical compiler invocation.
 * @param built - Actual compiler return, not a reconstructed manifest.
 * @param data - Complete actual on-disk and shipped JSON documents.
 * @param inputs - Frozen full original authors and independent review.
 * @param route - Peer, ordinary or reviewed author.
 * @param pass - First or second cold build.
 * @param roots - Already used actual private source/output identities.
 */
export async function captureZendGaugeBuild(options,built,data,inputs,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=zendGaugeInputPins().authors[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(built,{...data.manifest,output,targets: options.targets});for(const [path,value]of [[join(author,"lean-bridge.exports.json"),data.configuration],[join(output,"php-wasm-host-release.json"),data.manifest],[join(output,"package-set-receipt.json"),data.receipt],[join(output,"packages/php-wasm/package-set-receipt.json"),data.packageReceipt]])assert.deepEqual(await readFile(path),Buffer.from(canonicalJson(value)));if(pin.review)assert.equal(sha256(await readFile(join(author,"workshop.binding-ir.json"))),pin.review);const capture={product,suite: "gauge",route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,snapshot: options.lakeSnapshot.sha256,tree: pin.tree,configuration: hash(data.configuration),review: pin.review,data: hash(data),manifest: hash(data.manifest),receipt: hash(data.receipt),binding: data.manifest.bindingIrSha256,component: data.manifest.componentIdentity,runtime: data.manifest.runtimeIdentity,archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};await checkZendGaugeBuild(capture,data,inputs,roots);return capture;
}

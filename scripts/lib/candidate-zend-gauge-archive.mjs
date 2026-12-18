/** @file Reproject the original standalone Zend packages without loading any code from the upload. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";

export const gaugeProfile="php-wasm-zend-host-io-v1";
export const gaugeReview="e7771be351d4f09f81484714736e95e2c8c1f62b0dd41afb8f6c5e69b1bb82bb";
const named=id=>({kind: "named",id}),prim=name=>({kind: "primitive",name});
const box=named("host:meter.Box"),pair=named("lean:Gauge.Pair");
const hashes=map=>Object.fromEntries(Object.entries(map).map(([k,bytes])=>[k,sha256(bytes)]));

/**
 * Confirm that the two object fields and the function invoked by the PHP program
 * are present in the reconciled IR, not merely in a hand-written test report.
 *
 * @param ir - Public interface reconstructed from the Lean compiler output.
 */
export function gaugeFieldContract(ir)
{
	const host=ir.types.find(t=>t.id===box.id),record=ir.types.find(t=>t.id===pair.id);
	assert.deepEqual([host.kind,host.host],["resource",{dynamic: false,identity: "weak-canonical",targets: ["php"]}]);
	assert.equal(record.kind,"record");
	assert.deepEqual(record.fields.map(f=>[f.name,f.type,f.mutability]),[
		["lead",box,"immutable"]
		, ["sample",prim("bytes"),"immutable"]
		, ["sequence",prim("nat"),"immutable"]
		, ["spare",box,"immutable"]
	]);
	const flip=ir.declarations.find(f=>f.source.declaration==="Gauge.flip");
	assert.deepEqual([flip.id,flip.resultMode,flip.parameters.length],["lean:Gauge.flip","value",1]);
	const [input]=flip.parameters;
	assert.deepEqual([input.type,input.ownership,input.lifetime],[pair,"borrow",{scope: "call",anchor: null}]);
	assert.deepEqual(flip.result,{type: pair,ownership: "lease",lifetime: {scope: "explicit",anchor: null}});
	assert.deepEqual(flip.source.extensions["lean-bridge.dev/host-members"],["LeanBridge.Host.Php.Box.read"]);
	return {record: record.id,host: host.id,fields: ["lead","spare"],flip: flip.id};
}

/**
 * Recover the author project from Git, recompute its Lake graph, reconstruct the
 * public types and ABI and regenerate all three exact archive byte streams. Only
 * the shipped compiled binaries are inputs to projection; none is executed here.
 *
 * @param dir - An extracted, receipt-bound release handoff.
 * @param route - Ordinary Workshop, independently reviewed Workshop, or Sidekick.
 * @param load - Import trusted tools from the verified frozen candidate checkout.
 */
export async function reprojectZendGauge(dir,route,load)
{
	assert.ok(["ordinary","reviewed","peer"].includes(route));
	const root=await mkdtemp(join(tmpdir(),"zend-gauge-project-"));
	let source;
	try
	{
		const {prepareZendAuthorProject}=await load("tests/helpers/php-wasm-zend-project.mjs");
		const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
		const {elaboratedComponent}=await load("src/analyze/semantic-model.mjs");
		const {openHostProjectSource}=await load("src/build/host-project-source.mjs");
		const {reconcileHostExports}=await load("src/analyze/host-export-model.mjs");
		const {javaScriptHostBuildIdentity}=await load("src/build/javascript-wasm-host-component.mjs");
		const {javaScriptHostIOAbi}=await load("src/abi/component-host-io.mjs");
		const {writeJavaScriptIOPackages}=await load("src/release/javascript-wasm-io-package.mjs");
		const name=route==="peer"?"sidekick":"workshop";
		const {project,configPath,cfg}=await prepareZendAuthorProject(root,name,true,true,route!=="peer");
		if(route==="reviewed")
		{
			const fixture=new URL("../../tests/fixtures/candidate-zend-gauge/workshop.binding-ir.json",import.meta.url);
			assert.equal(sha256(await readFile(fixture)),gaugeReview);delete cfg.exports;
			await writeFile(configPath,canonicalJson(cfg));await copyFile(fixture,join(project,"workshop.binding-ir.json"));
		}
		const inventory=await inspectLeanProject(project),component=elaboratedComponent(inventory.project);
		source=await openHostProjectSource({project,inventory,component,targets: ["php-wasm"]});
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
		assert.deepEqual(receipt.component,component);assert.equal(receipt.source.treeSha256,inventory.sourceTreeSha256);
		assert.deepEqual(receipt.profiles.map(p=>p.id),[gaugeProfile]);
		const roles=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
		assert.deepEqual(Object.keys(roles).sort(),["api","component","runtime"]);assert.equal(receipt.packages.length,3);
		const archives={};
		for(const [k,p] of Object.entries(roles))
		{
			assert.deepEqual([p.target,p.profile,p.artifacts.length],["php-wasm",gaugeProfile,1]);
			archives[k]=await readFile(join(dir,p.artifacts[0].path));assert.equal(sha256(archives[k]),p.artifacts[0].sha256);
		}
		const unpack=b=>readClosedPackageTarGz(b,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
		const app=unpack(archives.component),rt=unpack(archives.runtime),json=n=>JSON.parse(app.get(n));
		const evidence=json("metadata/compiler.json"),build=json("metadata/wasm-build.json");
		const {ir,review}=source.projectContract;
		const {api}=reconcileHostExports({ir,component,review,selection: evidence.selection,metadata: evidence.metadata,owned: []});
		assert.equal(canonicalJson(api),app.get("metadata/binding-ir.json").toString());
		assert.equal(app.has("metadata/review.binding-ir.json"),route==="reviewed");
		const site=route==="peer"?null:gaugeFieldContract(api);
		if(!site)assert.ok(!api.types.some(t=>t.id===pair.id));
		const {compiler,inputs}=build;
		const identity=javaScriptHostBuildIdentity({api,ir,compiler,evidence,inputs}),abi=javaScriptHostIOAbi(api,ir,identity,true);
		const binary=app.get("internal/component.wasm"),broker=app.get("internal/host-domain.wasm");
		const out=join(root,"reprojected");await mkdir(out);
		await writeJavaScriptIOPackages({...source
			, root: out,phpWasm: true,configuration: cfg
			, compilation: {api,abi,evidence,compiler,inputs,binary,broker,integrity: sha256(binary),brokerIntegrity: sha256(broker)}
			, mainModule: rt.get("internal/main.mjs")
			, mainWasm: rt.get("internal/main.wasm")});
		await source.verify();
		const {receipt: rebuilt}=await readVerifiedPackageSetReceipt({receiptPath: join(out,"package-set-receipt.json")});
		const projected={...receipt,packages: receipt.packages.map(p=>({...p,artifacts: p.artifacts.map(a=>({...a,path: basename(a.path)}))}))};
		assert.deepEqual(rebuilt,projected);
		for(const p of rebuilt.packages)assert.deepEqual(await readFile(join(out,p.artifacts[0].path)),archives[p.role],p.role+" archive");
		return {
			tree: inventory.sourceTreeSha256
			, receipt: result.receiptSha256
			, archives: hashes(archives)
			, identity
			, runtime: roles.runtime.runtimeIdentity
			, binding: abi.bindingIrSha256
			, site
			, core: sha256(binary)
			, broker: sha256(broker)
			, review: evidence.reviewedSourceSha256};
	}
	finally
	{
		try
		{await source?.dispose();}finally
		{await rm(root,{recursive: true,force: true});}
	}
}

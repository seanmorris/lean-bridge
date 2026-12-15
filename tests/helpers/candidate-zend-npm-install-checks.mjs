/** @file Check the real offline npm install, its closed graph and archive provenance. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import test from "node:test";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {copiedEnvelopePackages,installEnvelopeNpmByName,installZendNpmByName,zendNpmPackages} from "../../scripts/lib/candidate-zend-npm-install.mjs";
import {inspectZendWorkerArchive,zendWorkerCallerPins,zendWorkerSites} from "../../scripts/lib/candidate-zend-worker-archive.mjs";
import {readClosedPackageTarGz} from "./closed-package-tar.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
const rt="@lean-bridge/runtime",apps=["@example/php-workshop","@example/php-sidekick"],version="0.0.0-task1.r"+"a".repeat(64);
/**
 * Build a fixture archive for offline npm resolution.
 *
 * @param name - Package to archive.
 * @param changes - Metadata overrides for rejection tests.
 */
function archive(name,changes={})
{
	const manifest={name,version: name===rt?version:"1.0.0",main: "index.cjs",...name===rt?{}:{dependencies: {[rt]: version}},...changes};
	const entries={"package.json": JSON.stringify(manifest),"index.cjs": name===rt?"module.exports=Object.freeze({})":"module.exports=require('@lean-bridge/runtime')"};
	const bytes=createDeterministicTarGzFromFiles({sourceDateEpoch: 1,files: Object.entries(entries).map(([path,body])=>({path: "package/"+path,mode: 0o644,bytes: Buffer.from(body)}))});
	return {name,version: manifest.version,bytes,sha256: sha(bytes)};
}
test("recursive copied packages require the exact transitive runtime and the genuine upstream interpreter peer",async()=>{
	const r="@lean-bridge/php-wasm-copied-runtime",a="@lean-bridge-test/recursive-php-wasm",v="0.0.0-copied1."+"a".repeat(64);
	const application=(over={})=>archive(a,{dependencies: {[r]: v},peerDependencies: {"php-wasm": "0.1.0"},...over});
	const runtime=archive(r,{version: v,dependencies: {}});
	assert.equal(copiedEnvelopePackages([application(),runtime]).length,2);
	for(const invalid of [
		[application()]
		, [application({peerDependencies: {}}),runtime]
		, [application({peerDependencies: {"php-wasm": "*"}}),runtime]
		, [application({dependencies: {[r]: "*"}}),runtime]
		, [application({peerDependenciesMeta: {"php-wasm": {optional: true}}}),runtime]
		, [application({scripts: {install: "unused"}}),runtime]
		, [application(),{...runtime,sha256: "0".repeat(64)}]])
		assert.throws(()=>copiedEnvelopePackages(invalid));
	await assert.rejects(installEnvelopeNpmByName("unused",[application(),runtime],{bytes: Buffer.from("not the upstream release")}),{code: "ERR_ASSERTION"});
});
test("two application names resolve one byte-identical runtime in a fresh offline npm install",async t=>{
	const app=await mkdtemp(join(tmpdir(),"zend-offline-app-"));t.after(()=>rm(app,{recursive: true,force: true}));
	const archives=[...apps,rt].map(n=>archive(n)),result=await installZendNpmByName(app,archives);
	assert.deepEqual(Object.keys(result.direct).sort(),[...apps].sort());assert.equal(result.packages[rt].archive,archives[2].sha256);
	const require=createRequire(join(app,"index.cjs"));assert.strictEqual(require(apps[0]),require(apps[1]));
	const lock=JSON.parse(await readFile(join(app,"package-lock.json")));assert.equal(lock.packages[""].dependencies[rt],undefined);
	await assert.rejects(installZendNpmByName(app,archives),/empty downstream project/u);
});
test("reject missing or extra roles, changed bytes, mismatched runtime pins, or additional dependency sources before installation",()=>{
	const [app,peer,r]=[...apps,rt].map(n=>archive(n));
	for(const x of [
		[app,r],[app,app,r],[app,peer,r,r],[{...app,sha256: r.sha256},peer,r]
		, [archive(app.name,{dependencies: {[rt]: "*"}}),peer,r]
		, [archive(app.name,{optionalDependencies: {other: "1.0.0"}}),peer,r]
		, [app,peer,archive(rt,{dependencies: {other: "1.0.0"}})]
		, [app,peer,archive(rt,{scripts: {install: "unused"}})]])
		assert.throws(()=>zendNpmPackages(x));
});
test("standalone Zend and pthread consumers reject each other's runtime, even when the package names match",()=>{
	const standalone="0.0.0-abi2."+"b".repeat(64),profile="php-wasm-zend-host-io-v1";
	const releases=[...apps.map(n=>archive(n,{dependencies: {[rt]: standalone}})),archive(rt,{version: standalone})];
	assert.equal(zendNpmPackages(releases,profile).length,3);
	assert.throws(()=>zendNpmPackages(releases));
	assert.throws(()=>zendNpmPackages([...apps,rt].map(n=>archive(n)),profile));
	assert.throws(()=>zendNpmPackages(releases,"unknown"));
});
test("Zend worker claims require the exact public PHP assertions and a wasm worker, not the native or standalone profile",()=>{
	const get=p=>readFileSync(new URL("../../"+p,import.meta.url));
	assert.equal(Object.keys(zendWorkerCallerPins(get)).length,6);
	assert.throws(()=>zendWorkerCallerPins(p=>p.endsWith("zend-installed.php")?Buffer.from("echo 'passed';"):get(p)));
	for(const invalid of [{phpNativeTaskObjects: true,phpTaskCallbacks: true},{phpWasmSyncObjects: true},{phpWasmTaskObjects: true,phpTaskCallbacks: false}])
	{
		assert.throws(()=>zendWorkerSites({}, {selection: invalid}),{code: "ERR_ASSERTION"});
	}
});
const retained=process.env.LEAN_BRIDGE_ZEND_WORKER_HANDOFF;
if(retained)test("reconstruct both author routes and their peer, and reject changed lease, callback or iterator contracts",async()=>{
	const rows={};
	for(const route of ["ordinary","reviewed","peer"]) rows[route]=await inspectZendWorkerArchive(join(retained,route),route);
	assert.equal(rows.ordinary.binding,rows.reviewed.binding);assert.notEqual(rows.ordinary.identity,rows.peer.identity);
	assert.equal(rows.peer.runtime,rows.reviewed.runtime);
	await assert.rejects(inspectZendWorkerArchive(join(retained,"ordinary"),"reviewed"));
	const d=join(retained,"ordinary"),receipt=JSON.parse(await readFile(join(d,"package-set-receipt.json")));
	const pkg=receipt.packages.find(p=>p.role==="component"),files=readClosedPackageTarGz(await readFile(join(d,pkg.artifacts[0].path)),{root: "package"});
	const ir=JSON.parse(files.get("metadata/binding-ir.json")),compiler=JSON.parse(files.get("metadata/compiler.json"));
	for(const corrupt of [x=>{x.declarations.find(v=>v.source.declaration==="Workshop.sameBox").result.ownership="copy";}
		, x=>{x.types.find(t=>t.id==="bridge:Retained_host3_Box_to_host3_Box").callable.reentry="none";}
		, x=>{x.declarations.find(v=>v.source.declaration==="Workshop.openCursor").source.extensions["lean-bridge.dev/pull-protocol"].next="Workshop.close";}]){
		const mutated=structuredClone(ir);corrupt(mutated);assert.throws(()=>zendWorkerSites(mutated,compiler));
		}
});

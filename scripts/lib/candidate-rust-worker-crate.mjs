/** @file Inspect an original Cargo component and verify its exact transitive runtime dependency. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readOwnedPerlCallbackVariantTar as readTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {rustWorkerApi} from "./candidate-rust-worker-api.mjs";

const one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Verify every shipped component member, including its compiled libraries and generated Rust types.
 * The caller verifies the separate runtime archive against the same package-set receipt.
 *
 * @param bytes - Original component crate bytes.
 * @param receipt - Authenticated outer package-set receipt.
 * @param name - Expected component from the ordinary, reviewed or independent peer handoff.
 */
export function rustWorkerCrate(bytes,receipt,name)
{
	assert.ok(["workshop","peer"].includes(name));
	const {facts,files,ir,ev}=openRustHostCrate(bytes,receipt,name,true);
	assert.equal(ev.selection.staticTaskOwner,"rust");
	return {...facts,api: rustWorkerApi(files.get("src/lib.rs"),ir),workers: sha256(files.get("lean-bridge/generated-workers.lean"))};
}
/**
 * Authenticate a host crate's registry dependency, inventory, native payloads and public IR.
 *
 * @param bytes - Original archive or receipt bytes.
 * @param receipt - Authenticated package receipt.
 * @param name - Expected package name.
 * @param worker - Worker configuration supplied by the host.
 */
export function openRustHostCrate(bytes,receipt,name,worker)
{
	assert.equal(typeof worker,"boolean");assert.ok(["workshop","peer","inspector"].includes(name));assert.equal(receipt.packages.length,2);
	const component=one(receipt.packages.filter(p=>p.role==="component")),provider=one(receipt.packages.filter(p=>p.role==="runtime"));
	const runtime="lean-bridge-task-runtime",profile="native-rust-host-v1";
	const [a,r]=[component,provider].map(p=>{assert.deepEqual([p.target,p.ecosystem,p.profile],["cargo","cargo",profile]);return one(p.artifacts);});
	assert.deepEqual([component.name,component.version,component.runtimeDelivery,provider.name,provider.runtimeDelivery],[name,"1.0.0","dependency",runtime,"provided"]);
	assert.deepEqual(component.requires,[{ecosystem: "cargo",name: runtime,version: provider.version}]);assert.deepEqual(provider.requires,[]);
	assert.equal(r.path,"archives/"+runtime+"-"+provider.version+".crate");assert.match(r.sha256,/^[0-9a-f]{64}$/u);
	assert.deepEqual([a.path,a.bytes,a.sha256],["archives/"+name+"-1.0.0.crate",bytes.length,sha256(bytes)]);
	assert.ok(bytes.length<=4<<20);const files=readTar(bytes,name+"-1.0.0"),inner="lean-bridge/package-receipt.json";
	const json=p=>JSON.parse(files.get(p)),meta=json(inner),ir=json("lean-bridge/binding-ir.json"),ev=json("lean-bridge/elaboration.json");
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(meta.files),inner].sort());
	for(const [k,v] of Object.entries(meta.files))assert.deepEqual(v,{bytes: files.get(k).length,sha256: sha256(files.get(k))},k);
	assert.deepEqual([meta.name,meta.version,meta.role,meta.profile,meta.schemaVersion],[name,"1.0.0","component",profile,1]);
	assert.deepEqual(receipt.component,{id: name+"@1.0.0",name,version: "1.0.0"});
	assert.match(meta.componentIdentity,/^[0-9a-f]{64}$/u);assert.match(meta.supportId,/^[0-9a-f]{64}$/u);
	assert.equal(provider.version,"1.0.0-r"+meta.supportId);assert.equal(component.runtimeIdentity,provider.runtimeIdentity);
	const binding=worker?hashBindingIr(ir):hostPublicHash(ir);
	assert.deepEqual(one(receipt.profiles),{id: profile,runtimeIdentity: meta.runtimeIdentity,bindingIrSha256: binding});
	assert.equal(meta.runtimeIdentity,component.runtimeIdentity);assert.equal(meta.bindingIrSha256,binding);
	assert.equal(ev.hostImportsSourceSha256,sha256(files.get("lean-bridge/host-imports.json")));
	assert.equal(ev.sourceTreeSha256,receipt.source.treeSha256);assert.match(ev.compilerSha256,/^[0-9a-f]{64}$/u);
	const lock=one(rustLockPackages(files.get("Cargo.lock").toString()).filter(p=>p.name===runtime));
	assert.deepEqual(lock,{name: runtime,version: provider.version,source: "registry+https://github.com/rust-lang/crates.io-index",checksum: r.sha256});
	const manifest=files.get("Cargo.toml").toString();
	assert.equal(one(manifest.split("\n").filter(l=>l.startsWith(runtime+" = "))),runtime+' = { version = "='+provider.version+'", '+(worker?"":"default-features = false, ")+'features = ["host-objects"] }');
	assert.equal(files.has("lean-bridge/generated-workers.lean"),worker);
	const stems=["rust_host","rust_host_domain",...worker?["task_resources"]:[]];
	const libs=[...files.keys()].filter(p=>p.startsWith("native/")).sort();assert.equal(libs.length,stems.length);
	for(const stem of stems)
	{
		const path=one(libs.filter(p=>new RegExp("^native/linux-x64/liblb_"+stem+"_[a-f0-9]{64}\\.so$","u").test(p)));
		if(stem==="rust_host")assert.equal(path,"native/linux-x64/liblb_rust_host_"+meta.componentIdentity+".so");
		const loader='("'+path.split("/").at(-1)+'", "'+meta.files[path].sha256+'", include_bytes!("../'+path+'"))';
		assert.ok(files.get("src/assets.rs").includes(loader),path);
		const elf=files.get(path);assert.deepEqual([...elf.subarray(0,6)],[127,69,76,70,2,1]);
		assert.equal(elf.readUInt16LE(16),3);assert.equal(elf.readUInt16LE(18),62);
	}
	return {files,ir,ev
		, facts: {
			component: a
			, runtime: r
			, componentIdentity: meta.componentIdentity
			, support: meta.supportId
			, binding: meta.bindingIrSha256
			, publicIr: meta.files["lean-bridge/binding-ir.json"].sha256
			, compiler: ev.compilerSha256
			, source: ev.sourceTreeSha256
			, reviewed: ev.reviewedSourceSha256
			, libraries: Object.fromEntries(libs.map(p=>[p,meta.files[p].sha256]))}};
}

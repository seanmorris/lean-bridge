/** @file Inspect authenticated crates independently of extraction, Cargo, and the original build. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readOwnedPerlCallbackVariantTar as readTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {dialsCratePair,rustCursorLine} from "./candidate-rust-immediate-install.mjs";
const root="lean-bridge/",index="registry+https://github.com/rust-lang/crates.io-index";
const inner=root+"package-receipt.json";
const json=(files,n)=>{const buf=files.get(n),v=JSON.parse(buf);assert.equal(buf.toString(),canonicalJson(v));return v;};
export const rustDialsProducer={verifier: "f0d0b951fe614ce3d3e247328c83b5d7830670ff",run: 48363231608,job: 148515165194};

/**
 * Verify the Dials crates against the source model and package receipt.
 *
 * @param dir - Working directory for the selected host.
 * @param receipt - Authenticated package receipt.
 * @param ir - Public binding IR for this author route.
 * @param ev - Elaboration evidence for the public declarations.
 */
export async function readDialsCrates(dir,receipt,ir,ev)
{
	const pair=dialsCratePair(receipt.packages),{component,provider}=pair,support=provider.version.match(/^1\.0\.0-r([a-f0-9]{64})$/u)[1];
	const profile=component.profile,runtime=component.runtimeIdentity;
	assert.deepEqual(receipt.component,ir.component);assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: hashBindingIr(ir),runtimeIdentity: runtime}]);
	const hashes={};let dependencies,publicApi;
	for(const p of [component,provider])
	{
		const [a]=p.artifacts,b=await readFile(join(dir,a.path));assert.deepEqual([b.length,sha256(b)],[a.bytes,a.sha256]);
		const files=readTar(b,p.name+"-"+p.version),m=json(files,inner);assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),inner].sort());
		for(const [n,v] of Object.entries(m.files))
		{const f=files.get(n);assert.deepEqual(v,{bytes: f.length,sha256: sha256(f)},n);}
		assert.deepEqual([m.role,m.runtimeIdentity,m.supportId],[p.role,runtime,support]);hashes[p.role]=sha256(files.get(inner));
		const libs=[...files.keys()].filter(k=>k.startsWith("native/")).sort();assert.ok(libs.length);
		for(const n of libs)
		{const f=files.get(n);assert.deepEqual([...f.subarray(0,6)],[127,69,76,70,2,1]);assert.deepEqual([f.readUInt16LE(16),f.readUInt16LE(18)],[3,62]);}
		if(p.role==="runtime")
		{
			assert.deepEqual([...m.profiles].sort(),["native-rust-host-v1","native-rust-io-v1","native-rust-task-v1"]);assert.equal(m.schemaVersion,2);
			const natives=["liblean_bridge_native.so","libleanshared.so"],manifest=json(files,root+"runtime.json");
			assert.deepEqual(libs,natives.map(n=>"native/linux-x64/"+n));
			for(const n of natives)assert.equal(sha256(files.get("native/linux-x64/"+n)),manifest.files["lib/"+n].sha256);
		}else
		{
			assert.deepEqual([m.schemaVersion,m.name,m.version,m.profile,m.bindingIrSha256],[1,p.name,p.version,profile,hashBindingIr(ir)]);
			assert.deepEqual(json(files,root+"binding-ir.json"),ir);assert.deepEqual(json(files,root+"elaboration.json"),ev);
			assert.match(m.componentIdentity,/^[a-f0-9]{64}$/u);const api=files.get("src/lib.rs");assert.match(api.toString(),/pub use native::Cursor/u);assert.doesNotMatch(api.toString(),/\b(?:Task|Stream|Future)\b/u);publicApi=sha256(api);
			const lines=files.get("Cargo.toml").toString().split("\n");
			assert.deepEqual(lines.filter(l=>l.startsWith(provider.name+" = ")),[provider.name+' = { version = "='+provider.version+'", default-features = false }']);
			const lock=rustLockPackages(files.get("Cargo.lock").toString());dependencies=lock.filter(x=>x.source);
			assert.equal(dependencies.filter(x=>x.name===provider.name).length,1);
			assert.deepEqual(dependencies.find(x=>x.name===provider.name),{name: provider.name,version: provider.version,source: index,checksum: provider.artifacts[0].sha256});
			assert.ok(!dependencies.some(x=>["async-io","futures-core"].includes(x.name)));
		}
	}
	return {hashes,pair,publicApi,dependencies};
}

/**
 * Check the installed Rust cursor and its published crates.
 *
 * @param i - Recorded downstream installation.
 * @param crates - Verified component and provider crates.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkRustDialsInstall(i,crates,inputs)
{
	const {hashes,pair: {component,provider},publicApi,dependencies}=crates;
	assert.match(i.tool,/^cargo 1\.90\.0 /u);assert.match(i.rustc,/^rustc 1\.90\.0 /u);
	for(const k of ["manifest","lock"])assert.match(i[k],/^[a-f0-9]{64}$/u);
	const resolved=[...dependencies,{name: component.name,version: component.version,source: index,checksum: component.artifacts[0].sha256}];
	const byName=(a,b)=>a.name.localeCompare(b.name,"en");
	assert.deepEqual([...i.resolved].sort(byName),resolved.sort(byName));
	const runs={original: {client: sha256(inputs.client),stdout: "",state: "closed"},boundary: {client: sha256(inputs.boundary),stdout: rustCursorLine,state: "closed"}};
	assert.deepEqual(i,{
		tool: i.tool
		, rustc: i.rustc
		, manifest: i.manifest
		, lock: i.lock
		, publicApi
		, inner: hashes
		, resolved: i.resolved
		, runs
		, graph: {
			direct: ["dials"]
			, componentDependencies: ["lean-bridge-task-runtime","num-bigint","sha2"]
			, provider: {name: provider.name,version: provider.version,features: [],dependencies: []}}});
}

/** @file Independently reopen a content-addressed Rust runtime and every native/source member. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {readOwnedPerlCallbackVariantTar as untar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
/**
 * Require the complete provider namespace, exact support ID and independently regenerated runtime sources.
 *
 * @param handoff - Authenticated release directory.
 * @param provider - Exact shared-runtime package record.
 */
export async function openStockRustRuntime(handoff,provider)
{
	const [archive]=provider.artifacts;assert.equal(provider.artifacts.length,1);const bytes=await readFile(join(handoff,archive.path));assert.deepEqual([bytes.length,sha256(bytes)],[archive.bytes,archive.sha256]);const members=untar(bytes,provider.name+"-"+provider.version),inner="lean-bridge/package-receipt.json",raw=members.get(inner),m=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(m));assert.deepEqual([...members.keys()].sort(),[...Object.keys(m.files),inner].sort());for(const [path,v] of Object.entries(m.files))
	{const b=members.get(path);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)},path);}
	assert.deepEqual([provider.name,provider.runtimeDelivery,provider.requires,m.schemaVersion,m.role,m.runtimeIdentity],["lean-bridge-task-runtime","provided",[],2,"runtime",provider.runtimeIdentity]);assert.deepEqual([...m.profiles].sort(),["native-rust-host-v1","native-rust-io-v1","native-rust-task-v1"]);const manifestRaw=members.get("lean-bridge/runtime.json"),manifest=JSON.parse(manifestRaw);assert.equal(manifestRaw.toString(),canonicalJson(manifest));assert.equal(sha256(manifestRaw),provider.runtimeIdentity);const libraries={};assert.deepEqual([...members.keys()].filter(n=>n.startsWith("native/")).sort(),["liblean_bridge_native.so","libleanshared.so"].map(n=>"native/linux-x64/"+n));for(const name of ["liblean_bridge_native.so","libleanshared.so"])
	{const path="native/linux-x64/"+name;validateNativeElf(members.get(path));assert.deepEqual(m.files[path],manifest.files["lib/"+name]);libraries[path]=m.files[path];}
	const asset=n=>readFile(new URL("../../src/backends/rust/task-runtime/"+n,import.meta.url));for(const name of ["lib.rs","resource.rs","callback.rs","delivery.rs","owner.rs","port.rs","worker.rs"])
	{
		const b=await asset("src/"+name),expected=name==="lib.rs"?Buffer.concat([b,Buffer.from('\n#[doc(hidden)] pub mod __assets { pub static LEAN:&[u8]=include_bytes!("../native/linux-x64/libleanshared.so"); pub static BROKER:&[u8]=include_bytes!("../native/linux-x64/liblean_bridge_native.so"); }\n')]):b;assert.deepEqual(members.get("src/"+name),expected);
	}
	const supportManifest=await asset("Cargo.toml"),supportLock=await asset("Cargo.lock"),descriptor={schemaVersion: 2,role: "runtime",profiles: ["native-rust-io-v1","native-rust-task-v1","native-rust-host-v1"],runtimeIdentity: provider.runtimeIdentity},supportId=sha256(canonicalJson({descriptor,files: Object.fromEntries(Object.entries(m.files).filter(([n])=>!["Cargo.toml","Cargo.lock"].includes(n))),manifest: sha256(supportManifest),lock: sha256(supportLock)}));assert.equal(provider.version,"1.0.0-r"+supportId);assert.equal(m.supportId,supportId);const seed='name = "lean-bridge-task-runtime"\nversion = "0.1.0"',final='name = "lean-bridge-task-runtime"\nversion = "'+provider.version+'"';for(const [name,b] of [["Cargo.toml",supportManifest],["Cargo.lock",supportLock]])
	{assert.equal(b.toString().split(seed).length,2);assert.equal(members.get(name).toString(),b.toString().replace(seed,final));}
	return {archive,inner: sha256(raw),supportId,runtimeIdentity: provider.runtimeIdentity,libraries,files: {...m.files,[inner]: {bytes: raw.length,sha256: sha256(raw)}}};
}

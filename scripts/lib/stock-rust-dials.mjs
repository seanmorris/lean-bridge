/** @file Independently reopen the exact component/runtime crates and regenerate their Rust native loader. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reconcileHostExports} from "../../src/analyze/host-export-model.mjs";
import {generateCTaskExports} from "../../src/backends/c/task-exports.mjs";
import {generateRustTaskSources} from "../../src/backends/rust/task-crate.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {readOwnedPerlCallbackVariantTar as readTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {readDialsCrates} from "./candidate-rust-dials-archive.mjs";
import {dialsSites} from "./candidate-dials.mjs";
const hash=v=>sha256(canonicalJson(v)),inner="lean-bridge/package-receipt.json",runtimeName="lean-bridge-task-runtime";
/**
 * Require the complete original namespace, exact runtime dependency and source-derived native adapters.
 *
 * @param handoff - Exact two-crate package-set handoff.
 * @param data - Independently read configuration, receipt, IR and elaboration.
 */
export async function openStockRustDials(handoff,data)
{
	const {configuration,receipt,ir,elaboration: ev}=data,crates=await readDialsCrates(handoff,receipt,ir,ev),{component,provider}=crates.pair,files={},members={},libraries={};
	assert.equal(hash(configuration),ev.configurationSha256);dialsSites(ir,"cargo");assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources,ev.hostImportsSourceSha256],[true,[],[],[],null]);
	for(const p of [component,provider])
	{
		const b=await readFile(join(handoff,p.artifacts[0].path)),payload=readTar(b,p.name+"-"+p.version),raw=payload.get(inner),m=JSON.parse(raw);members[p.role]=payload;files[p.role]={...m.files,[inner]: {bytes: raw.length,sha256: sha256(raw)}};
		for(const [n,v] of Object.entries(files[p.role]))if(n.startsWith("native/"))
		{validateNativeElf(payload.get(n));libraries[p.role+"/"+n]=v;}
	}
	assert.deepEqual(Object.keys(libraries).sort(),["component/native/linux-x64/liblbc_dials.so","runtime/native/linux-x64/liblean_bridge_native.so","runtime/native/linux-x64/libleanshared.so"]);
	const app=members.component,runtime=members.runtime,meta=JSON.parse(app.get(inner)),rt=JSON.parse(runtime.get(inner)),runtimeBytes=runtime.get("lean-bridge/runtime.json");assert.equal(sha256(runtimeBytes),component.runtimeIdentity);assert.equal(runtimeBytes.toString(),canonicalJson(JSON.parse(runtimeBytes)));assert.deepEqual([meta.glibcMinimumVersion,meta.profile],["2.38","native-rust-io-v1"]);
	const reconstructed=reconcileHostExports({ir: null,owned: [],component: ir.component,metadata: ev.metadata,selection: ev.selection,review: ev.reviewedSourceSha256?{source: canonicalJson(ir)}:null});assert.deepEqual(reconstructed.api,ir);
	const generated=generateCTaskExports({name: "dials",modules: configuration.modules,entries: reconstructed.entries,resources: [],synchronousIO: true,rustCallbacks: true,integerMode: "words",componentIdentity: meta.componentIdentity});
	assert.deepEqual(app.get("lean-bridge/generated.lean"),Buffer.from(generated.entryLean));assert.deepEqual(app.get("lean-bridge/adapter.h"),Buffer.from(generated.header));
	const source=await generateRustTaskSources({prefix: generated.prefix,entries: reconstructed.entries,synchronousIO: true,resources: [],evidence: {runtimeIdentity: component.runtimeIdentity,library: "liblbc_dials.so",libraries: Object.fromEntries(Object.entries(libraries).map(([n,h])=>[n.split("/").at(-1),h.sha256]))},onceStatus: generated.onceStatus});
	assert.deepEqual(Object.keys(source).sort(),Object.keys(files.component).filter(n=>n.endsWith(".rs")).sort());for(const [n,b] of Object.entries(source))assert.deepEqual(app.get(n),Buffer.from(b),n);
	const asset=async n=>readFile(new URL("../../src/backends/rust/task-runtime/"+n,import.meta.url));
	for(const name of ["lib.rs","resource.rs","callback.rs","delivery.rs","owner.rs","port.rs","worker.rs"])
	{
		const b=await asset("src/"+name),expected=name==="lib.rs"?Buffer.concat([b,Buffer.from('\n#[doc(hidden)] pub mod __assets { pub static LEAN:&[u8]=include_bytes!("../native/linux-x64/libleanshared.so"); pub static BROKER:&[u8]=include_bytes!("../native/linux-x64/liblean_bridge_native.so"); }\n')]):b;assert.deepEqual(runtime.get("src/"+name),expected);
	}
	const supportManifest=await asset("Cargo.toml"),supportLock=await asset("Cargo.lock"),descriptor={schemaVersion: 2,role: "runtime",profiles: ["native-rust-io-v1","native-rust-task-v1","native-rust-host-v1"],runtimeIdentity: component.runtimeIdentity};
	const supportId=hash({descriptor,files: Object.fromEntries(Object.entries(rt.files).filter(([n])=>!["Cargo.toml","Cargo.lock"].includes(n))),manifest: sha256(supportManifest),lock: sha256(supportLock)});assert.equal(provider.version,"1.0.0-r"+supportId);assert.equal(meta.supportId,supportId);assert.equal(rt.supportId,supportId);
	const seed='name = "lean-bridge-task-runtime"\nversion = "0.1.0"',final='name = "lean-bridge-task-runtime"\nversion = "'+provider.version+'"';for(const [name,b] of [["Cargo.toml",supportManifest],["Cargo.lock",supportLock]])
	{assert.equal(b.toString().split(seed).length,2);assert.equal(runtime.get(name).toString(),b.toString().replace(seed,final));}
	const lock=await readFile(new URL("../../src/backends/rust/sync-component.lock",import.meta.url));assert.equal(sha256(lock),"462dbe36b9617bef5c9d95b5586f0efa394999fa7e6e346f8ed67e272590757b");const dependencies=rustLockPackages(lock.toString()).filter(p=>p.source);assert.deepEqual(crates.dependencies.filter(p=>p.name!==runtimeName),dependencies);
	return {facts: {crates,supportId,libraries,generated: hash(Object.fromEntries(Object.entries(source).map(([n,b])=>[n,sha256(b)]))),lock: sha256(lock)},files};
}

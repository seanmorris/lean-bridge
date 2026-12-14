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
import {rustDialsOriginal} from "./rust-dials-original.mjs";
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
/**
 * Bind both source-free placements to Cargo's exact automatic runtime selection and the original callers.
 *
 * @param stock - Actual isolated Cargo build and subsequent binary executions.
 * @param opened - Complete independently reopened component/runtime inventories.
 * @param sources - Pinned original caller inventory.
 * @param route - Independently selected author route.
 * @param receipt - Exact two-crate package-set receipt.
 */
export function checkStockRustDials(stock,opened,sources,route,receipt)
{
	const old=rustDialsOriginal().routes[route].trials[0].semantic.install,{component,provider}=opened.facts.crates.pair;
	assert.deepEqual(Object.keys(stock).sort(),["archives","cargo","executables","graph","image","inner","lock","manifest","normalExitCleanup","observations","receipt","registry","resolved","rustc","sourceRemoved","tool","version"]);
	assert.deepEqual([stock.image,stock.version,stock.tool,stock.receipt,stock.archives,stock.registry,stock.manifest,stock.lock,stock.inner,stock.graph,stock.resolved,stock.sourceRemoved,stock.normalExitCleanup],["sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",old.rustc,old.tool,hash(receipt),{component: component.artifacts[0].sha256,runtime: provider.artifacts[0].sha256},"f4f1f4f5e12f2fff28d5c79387be4fd9faf652db157e0c31ff853fa1589d6f8c",old.manifest,old.lock,opened.facts.crates.hashes,old.graph,old.resolved,true,true]);
	for(const h of [stock.rustc,stock.cargo,...Object.values(stock.executables)])assert.match(h,/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(stock.executables).sort(),["boundary","original"]);assert.notEqual(stock.executables.boundary,stock.executables.original);
	const programs=Object.fromEntries([["original","tests/fixtures/native-immediate-cursor/consumer.rs"],["boundary","verifier:observations.rs"]].map(([id,key])=>[id,{caller: sources[key],stdout: old.runs[id].stdout,state: "closed"}]));assert.deepEqual(stock.observations,{installed: programs,relocated: programs});
}
/**
 * Caller binaries may embed temporary build paths; no other stock evidence may differ.
 *
 * @param before - Checked historical stock build.
 * @param after - Checked repaired stock build.
 */
export function compareStockRustDials(before,after)
{
	const comparable=r=>{
		assert.deepEqual(Object.keys(r.executables).sort(),["boundary","original"]);for(const h of Object.values(r.executables))assert.match(h,/^[a-f0-9]{64}$/u);assert.notEqual(r.executables.original,r.executables.boundary);const copy=structuredClone(r);delete copy.executables;return copy;
	};assert.deepEqual(comparable(after),comparable(before));
}

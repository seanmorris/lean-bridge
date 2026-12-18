/** @file Independently reopen the exact Journal component/runtime crates and regenerate every public native adapter. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reconcileHostExports} from "../../src/analyze/host-export-model.mjs";
import {generateCTaskExports} from "../../src/backends/c/task-exports.mjs";
import {generateRustTaskSources} from "../../src/backends/rust/task-crate.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {readOwnedPerlCallbackVariantTar as readTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";

import {checkJournalSites,journalCratePair,rustJournalManifest,rustJournalLine} from "./rust-journal-contract.mjs";

const hash=v=>sha256(canonicalJson(v)),inner="lean-bridge/package-receipt.json",runtimeName="lean-bridge-task-runtime";
/**
 * Require the complete original namespace, exact runtime dependency and source-derived native adapters.
 *
 * @param handoff - Exact two-crate package-set handoff.
 * @param data - Independently read configuration, receipt, IR and elaboration.
 */
export async function openStockRustJournal(handoff,data)
{
	const {configuration,receipt,ir,elaboration: ev}=data,crates=await readJournalCrates(handoff,receipt,ir,ev),{component,provider}=crates.pair,files={},members={},libraries={};
	assert.equal(hash(configuration),ev.configurationSha256);checkJournalSites(ir);assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources,ev.hostImportsSourceSha256],[true,[],[],[],null]);
	for(const p of [component,provider])
	{
		const b=await readFile(join(handoff,p.artifacts[0].path)),payload=readTar(b,p.name+"-"+p.version),raw=payload.get(inner),m=JSON.parse(raw);members[p.role]=payload;files[p.role]={...m.files,[inner]: {bytes: raw.length,sha256: sha256(raw)}};
		for(const [n,v] of Object.entries(files[p.role]))if(n.startsWith("native/"))
		{validateNativeElf(payload.get(n));libraries[p.role+"/"+n]=v;}
	}
	assert.deepEqual(Object.keys(libraries).sort(),["component/native/linux-x64/liblbc_journal_rs.so","runtime/native/linux-x64/liblean_bridge_native.so","runtime/native/linux-x64/libleanshared.so"]);
	const app=members.component,runtime=members.runtime,meta=JSON.parse(app.get(inner)),rt=JSON.parse(runtime.get(inner)),runtimeBytes=runtime.get("lean-bridge/runtime.json");assert.equal(sha256(runtimeBytes),component.runtimeIdentity);assert.equal(runtimeBytes.toString(),canonicalJson(JSON.parse(runtimeBytes)));assert.deepEqual([meta.glibcMinimumVersion,meta.profile],["2.38","native-rust-io-v1"]);
	const reconstructed=reconcileHostExports({ir: null,owned: [],component: ir.component,metadata: ev.metadata,selection: ev.selection,review: ev.reviewedSourceSha256?{source: canonicalJson(ir)}:null});assert.deepEqual(reconstructed.api,ir);
	const generated=generateCTaskExports({name: "journal-rs",modules: configuration.modules,entries: reconstructed.entries,resources: [],synchronousIO: true,rustCallbacks: true,integerMode: "words",componentIdentity: meta.componentIdentity});
	assert.deepEqual(app.get("lean-bridge/generated.lean"),Buffer.from(generated.entryLean));assert.deepEqual(app.get("lean-bridge/adapter.h"),Buffer.from(generated.header));
	const source=await generateRustTaskSources({prefix: generated.prefix,entries: reconstructed.entries,synchronousIO: true,resources: [],evidence: {runtimeIdentity: component.runtimeIdentity,library: "liblbc_journal_rs.so",libraries: Object.fromEntries(Object.entries(libraries).map(([n,h])=>[n.split("/").at(-1),h.sha256]))},onceStatus: generated.onceStatus});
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
 * Reopen both closed crates and check every listed byte, public model and ordinary Cargo dependency.
 *
 * @param dir - Exact two-crate handoff.
 * @param receipt - Verified package-set receipt.
 * @param ir - Independently read public interface.
 * @param ev - Independently read elaboration.
 */
async function readJournalCrates(dir,receipt,ir,ev)
{
	const pair=journalCratePair(receipt.packages),{component,provider}=pair,support=provider.version.slice("1.0.0-r".length),profile=component.profile,runtime=component.runtimeIdentity;assert.deepEqual(receipt.component,ir.component);assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: hashBindingIr(ir),runtimeIdentity: runtime}]);
	const hashes={};let dependencies,publicApi;for(const p of [component,provider])
	{
		const [a]=p.artifacts,b=await readFile(join(dir,a.path));assert.deepEqual([b.length,sha256(b)],[a.bytes,a.sha256]);const files=readTar(b,p.name+"-"+p.version),raw=files.get(inner),m=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(m));assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),inner].sort());for(const [n,v] of Object.entries(m.files))
		{const f=files.get(n);assert.deepEqual(v,{bytes: f.length,sha256: sha256(f)},n);}
		assert.deepEqual([m.role,m.runtimeIdentity,m.supportId],[p.role,runtime,support]);hashes[p.role]=sha256(raw);
		if(p.role==="runtime")
		{
			assert.deepEqual([...m.profiles].sort(),["native-rust-host-v1","native-rust-io-v1","native-rust-task-v1"]);assert.equal(m.schemaVersion,2);const manifest=JSON.parse(files.get("lean-bridge/runtime.json"));assert.deepEqual([...files.keys()].filter(n=>n.startsWith("native/")).sort(),["liblean_bridge_native.so","libleanshared.so"].map(n=>"native/linux-x64/"+n));for(const n of ["liblean_bridge_native.so","libleanshared.so"])assert.deepEqual(m.files["native/linux-x64/"+n],manifest.files["lib/"+n]);
		}
		else
		{
			assert.deepEqual([m.schemaVersion,m.name,m.version,m.profile,m.bindingIrSha256],[1,p.name,p.version,profile,receipt.profiles[0].bindingIrSha256]);assert.deepEqual(files.get("lean-bridge/binding-ir.json"),Buffer.from(canonicalJson(ir)));assert.deepEqual(files.get("lean-bridge/elaboration.json"),Buffer.from(canonicalJson(ev)));assert.match(m.componentIdentity,/^[a-f0-9]{64}$/u);
			const api=files.get("src/lib.rs");assert.doesNotMatch(api.toString(),/\b(?:Task|Stream|Future|Cursor)\b/u);publicApi=sha256(api);assert.deepEqual(files.get("Cargo.toml").toString().split("\n").filter(l=>l.startsWith(provider.name+" = ")),[provider.name+' = { version = "='+provider.version+'", default-features = false }']);
			dependencies=rustLockPackages(files.get("Cargo.lock").toString()).filter(p=>p.source);assert.equal(dependencies.filter(p=>p.name===provider.name).length,1);assert.deepEqual(dependencies.find(p=>p.name===provider.name),{name: provider.name,version: provider.version,source: "registry+https://github.com/rust-lang/crates.io-index",checksum: provider.artifacts[0].sha256});assert.ok(!dependencies.some(p=>["async-io","futures-core","polling"].includes(p.name)));
		}
	}return {hashes,pair,publicApi,dependencies};
}

/**
 * Bind both source-free placements to exact automatic runtime resolution and actual original/IO-boundary executions.
 *
 * @param stock - Actual isolated stock Cargo result.
 * @param opened - Independently reopened complete crate inventories.
 * @param sources - Original and independent boundary caller digests.
 * @param receipt - Exact package-set receipt.
 */
export function checkStockRustJournal(stock,opened,sources,receipt)
{
	const {component,provider}=opened.facts.crates.pair;assert.deepEqual(Object.keys(stock).sort(),["archives","cargo","executables","graph","image","inner","lock","manifest","normalExitCleanup","observations","receipt","registry","resolved","rustc","sourceRemoved","tool","version"]);
	assert.deepEqual([stock.image,stock.version,stock.tool,stock.receipt,stock.archives,stock.registry,stock.manifest,stock.inner,stock.graph,stock.sourceRemoved,stock.normalExitCleanup],["sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6","rustc 1.90.0 (1159e78c4 2025-09-14)","cargo 1.90.0 (840b83a10 2025-07-30)",hash(receipt),{component: component.artifacts[0].sha256,runtime: provider.artifacts[0].sha256},"f4f1f4f5e12f2fff28d5c79387be4fd9faf652db157e0c31ff853fa1589d6f8c",sha256(rustJournalManifest),opened.facts.crates.hashes,{direct: ["journal-rs"],componentDependencies: [runtimeName,"num-bigint","sha2"],provider: {name: provider.name,version: provider.version,features: [],dependencies: []}},true,true]);
	const expected=[...opened.facts.crates.dependencies,{name: component.name,version: component.version,source: "registry+https://github.com/rust-lang/crates.io-index",checksum: component.artifacts[0].sha256}],sort=(a,b)=>a.name.localeCompare(b.name,"en");assert.deepEqual([...stock.resolved].sort(sort),expected.sort(sort));
	for(const h of [stock.rustc,stock.cargo,stock.lock,...Object.values(stock.executables)])assert.match(h,/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(stock.executables).sort(),["boundary","original"]);assert.notEqual(stock.executables.boundary,stock.executables.original);
	const programs={original: {caller: sources["tests/fixtures/native-sync-io-clients/consumer.rs"],stdout: "",state: "closed"},boundary: {caller: sources["verifier:observations.rs"],stdout: rustJournalLine,state: "closed"}};for(const v of Object.values(programs))assert.match(v.caller,/^[a-f0-9]{64}$/u);assert.deepEqual(stock.observations,{installed: programs,relocated: programs});
}
/**
 * Only independently checked caller binaries may contain different temporary downstream build paths.
 *
 * @param before - Checked historical stock result.
 * @param after - Checked repaired stock result.
 */
export function compareStockRustJournal(before,after)
{
	const comparable=r=>{
		assert.deepEqual(Object.keys(r.executables).sort(),["boundary","original"]);for(const h of Object.values(r.executables))assert.match(h,/^[a-f0-9]{64}$/u);assert.notEqual(r.executables.original,r.executables.boundary);const copy=structuredClone(r);delete copy.executables;return copy;
	};assert.deepEqual(comparable(after),comparable(before));
}

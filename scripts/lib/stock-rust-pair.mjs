/** @file Reopen actual Gauge/Inspector Cargo packages and regenerate the complete public Rust/Lean/native-loader sources. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reconcileHostExports} from "../../src/analyze/host-export-model.mjs";
import {staticHostMembers} from "../../src/backends/native/static-host-members.mjs";
import {emitWordHostMembers} from "../../src/backends/native/word-host-members.mjs";
import {emitWordHostExports} from "../../src/backends/native/word-host-exports.mjs";
import {wordHostFrame} from "../../src/backends/native/word-host-frame.mjs";
import {rustHostFacade} from "../../src/backends/rust/host-facade.mjs";
import {copiedRustAssets} from "../../src/backends/rust/copied-assets.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {openRustHostCrate} from "./candidate-rust-worker-crate.mjs";
import {pairRoutes,rustPairSites} from "./candidate-rust-pair-archives.mjs";
import {openStockRustRuntime} from "./stock-rust-runtime.mjs";
import {rustPairOriginal} from "./rust-pair-original.mjs";
import {rustPairOrders,rustPairOutput} from "./candidate-rust-pair-inputs.mjs";
import {rustPairManifest} from "./stock-rust-pair-contract.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
const hash=v=>sha256(canonicalJson(v));
const stockRustSyncLock=readFileSync(new URL("../../src/backends/rust/sync-component.lock",import.meta.url),"utf8");assert.equal(sha256(stockRustSyncLock),"462dbe36b9617bef5c9d95b5586f0efa394999fa7e6e346f8ed67e272590757b");
/**
 * Bind the complete archive to its compiled host model and generated public API without compiling Lean.
 *
 * @param handoff - Authenticated two-crate package-set directory.
 * @param data - Actual configuration, receipt, public IR and elaboration.
 * @param route - Ordinary Gauge, reviewed Gauge or independent Inspector.
 */
export async function openStockRustPair(handoff,data,route)
{
	assert.ok(pairRoutes.includes(route));const {receipt,ir,elaboration: ev}=data,name=route==="peer"?"inspector":"workshop",component=receipt.packages.find(p=>p.role==="component"),provider=receipt.packages.find(p=>p.role==="runtime");assert.equal(receipt.packages.length,2);const opened=openRustHostCrate(await readFile(join(handoff,component.artifacts[0].path)),receipt,name,false),{files,facts}=opened;assert.deepEqual([opened.ir,opened.ev],[ir,ev]);const runtime=await openStockRustRuntime(handoff,provider),raw=files.get("lean-bridge/package-receipt.json"),meta=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(meta));assert.equal(meta.supportId,runtime.supportId);assert.equal(meta.glibcMinimumVersion,"2.38");const privateRaw=files.get("lean-bridge/host-imports.json"),imports=JSON.parse(privateRaw);assert.equal(privateRaw.toString(),canonicalJson(imports));const modules=ev.selection.exportModules;assert.deepEqual(modules,[route==="peer"?"Inspector":"Workshop"]);if(data.configuration)assert.deepEqual(data.configuration.modules,modules);
	assert.deepEqual([ev.selection.hostModule,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],["LeanBridge.Host.Rust",[],[],[]]);const reconstructed=reconcileHostExports({ir: imports,metadata: ev.metadata,selection: ev.selection,component: ir.component,review: ev.reviewedSourceSha256?{source: canonicalJson(ir)}:null,owned: []});assert.deepEqual(reconstructed.api,ir);const model=staticHostMembers(imports,"rust"),members=emitWordHostMembers(imports,{...model,kinds: model.kinds.map(k=>({...k,strong: k.identity==="strong-canonical"}))},"rust"),gen=id=>emitWordHostExports({ir: imports,entries: reconstructed.entries,modules,identity: id},members,"rust");
	const domainInputs=["dotnet/host-domain.c","dotnet/host-domain.h","dotnet/host-frame.h","rust/host-owner-cookie.c"],hashes={};for(const file of [...domainInputs,"dotnet/host-wire.h","c/task-integers.h","c/host-copied.h"])hashes[file]=sha256(await readFile(new URL("../../src/backends/"+file,import.meta.url)));hashes.frame=sha256(await wordHostFrame("rust"));const domainId=hash({runtimeIdentity: provider.runtimeIdentity,hashes: Object.fromEntries(domainInputs.map(n=>[n,hashes[n]]))}),base=gen("0".repeat(64)),publicBase={header: "",source: "",symbols: [base.prefix+"_call",base.prefix+"_clear"]},identity=hash({domainId,api: ir,evidence: ev,hashes,publicBase,header: base.header,source: base.source,entry: base.entryLean,name,version: "1.0.0"});assert.equal(identity,meta.componentIdentity);const generated=gen(identity);assert.deepEqual(files.get("lean-bridge/generated.lean"),Buffer.from(generated.entryLean));assert.deepEqual(files.get("lean-bridge/adapter.h"),Buffer.from(generated.header));
	const libraries={...runtime.libraries};for(const [path,id] of Object.entries(meta.files))if(path.startsWith("native/"))
	{validateNativeElf(files.get(path));libraries[path]=id;}
	assert.deepEqual(Object.keys(libraries).sort(),["lib"+generated.prefix+".so","liblb_rust_host_domain_"+domainId+".so","liblean_bridge_native.so","libleanshared.so"].map(n=>"native/linux-x64/"+n).sort());const source={"src/lib.rs": rustHostFacade({ir: imports,model,entries: reconstructed.entries,domainId,prefix: generated.prefix,embedded: true}),"src/assets.rs": copiedRustAssets({runtimeIdentity: provider.runtimeIdentity,library: "lib"+generated.prefix+".so",libraries: Object.fromEntries(Object.entries(libraries).map(([n,v])=>[n.split("/").at(-1),v.sha256]))},{task: true})};assert.deepEqual([...files.keys()].filter(n=>n.endsWith(".rs")).sort(),Object.keys(source).sort());for(const [path,b] of Object.entries(source))assert.deepEqual(files.get(path),Buffer.from(b));
	return {facts: {...facts,inner: sha256(raw),runtime,domainId,sites: route==="peer"?null:rustPairSites(ir),generated: hash(Object.fromEntries(Object.entries(source).map(([n,b])=>[n,sha256(b)])))},files: {...meta.files,["lean-bridge/package-receipt.json"]: {bytes: raw.length,sha256: sha256(raw)}}};
}
/**
 * Bind the unchanged original field/lifetime caller, negative compiler probe and both placements to actual package identities.
 *
 * @param stock - Actual isolated stock Cargo result.
 * @param primary - Independently reopened Gauge component and runtime.
 * @param peer - Independently reopened Inspector component and runtime.
 * @param route - Ordinary or independently reviewed Gauge author.
 */
export function checkStockRustPair(stock,primary,peer,route)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.deepEqual(Object.keys(stock).sort(),["archives","cargo","executable","graph","image","inner","manifest","normalExitCleanup","observations","registry","rejected","rustc","sourceRemoved","tool","version"]);const p=primary.facts,q=peer.facts,original=rustPairOriginal(),old=original.records.semantic.clients[route][0].graph;assert.deepEqual(p.runtime,q.runtime);assert.equal(p.support,q.support);assert.equal(p.domainId,q.domainId);assert.deepEqual([stock.image,stock.version,stock.tool,stock.archives,stock.registry,stock.manifest,stock.inner,stock.sourceRemoved,stock.normalExitCleanup],["sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6","rustc 1.90.0 (1159e78c4 2025-09-14)","cargo 1.90.0 (840b83a10 2025-07-30)",{workshop: p.component.sha256,inspector: q.component.sha256,"lean-bridge-task-runtime": p.runtime.archive.sha256},"f4f1f4f5e12f2fff28d5c79387be4fd9faf652db157e0c31ff853fa1589d6f8c",sha256(rustPairManifest),{workshop: p.inner,inspector: q.inner,"lean-bridge-task-runtime": p.runtime.inner},true,true]);for(const h of [stock.rustc,stock.cargo,stock.executable,stock.rejected.diagnostics])assert.match(h,/^[a-f0-9]{64}$/u);assert.deepEqual(stock.rejected,{caller: "e5444462385fed7c3e9761c9e85f08e1ad8e91910538ac31d9f3861a3535428f",exitCode: 101,diagnostics: stock.rejected.diagnostics,wrongOwnerRejected: true});const runtime="lean-bridge-task-runtime",children=[runtime,"num-bigint","sha2"],resolved=stock.graph.resolved;assert.deepEqual(stock.graph,{direct: ["inspector","workshop"],children: {workshop: children,inspector: children},provider: {name: runtime,version: "1.0.0-r"+p.support,features: ["host-objects"],dependencies: []},resolved,summary: old});
	const source="registry+https://github.com/rust-lang/crates.io-index",expected=rustLockPackages(stockRustSyncLock).filter(p=>p.source);expected.push(...[["workshop","1.0.0",p.component.sha256],["inspector","1.0.0",q.component.sha256],[runtime,"1.0.0-r"+p.support,p.runtime.archive.sha256]].map(([name,version,checksum])=>({name,version,source,checksum})));const sort=(a,b)=>a.name.localeCompare(b.name,"en");assert.deepEqual([...resolved].sort(sort),expected.sort(sort));assert.equal(hash(resolved),old.registry);
	assert.deepEqual([stock.rustc,stock.cargo],[original.tools.rustc.sha256,original.tools.cargo.sha256]);const calls=Object.fromEntries(rustPairOrders.map(order=>[order,{caller: "8e5ff5e294c8d3f311fd5ef45a51106bfb7d26fd8192c7ef5fa96b068e77d7e7",stdout: rustPairOutput(order)+"\n"}]));assert.deepEqual(stock.observations,{installed: calls,relocated: calls});
}
/**
 * Build paths may change only the separately validated caller binary and actual compiler diagnostic hashes.
 *
 * @param before - Independently executed historical stock control.
 * @param after - Independently executed repaired stock result.
 */
export function compareStockRustPair(before,after)
{
	const comparable=r=>{
		assert.match(r.executable,/^[a-f0-9]{64}$/u);assert.match(r.rejected.diagnostics,/^[a-f0-9]{64}$/u);const copy=structuredClone(r);delete copy.executable;delete copy.rejected.diagnostics;return copy;
	};assert.deepEqual(comparable(after),comparable(before));
}

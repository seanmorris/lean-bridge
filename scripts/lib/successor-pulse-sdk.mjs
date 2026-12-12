/** @file Reconcile real Pulse calls with the author inputs, compiler records and libraries inside each installed SDK. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {pulseBinding,pulseDocument,pulseReview} from "./successor-pulse-contract.mjs";

export const pulseTrees={c: {ordinary: "c8a71603c655ef959310228f51b7d098c0b0e4e368553028ac6b4fcb51a1b8db",reviewed: "0337dc306a9d509f41fb4881c2833f8283031b0f899e4c2f40eec7317960e191"},cpp: {ordinary: "fe89eae70a1251264ca9c452935630505f54f939f0adecd4afcbcf3b9221ced9",reviewed: "8f3e9bcbe8e4c720991d6baeace0791fad202114e23c0d550b4be7c40c3bbb49"}};
export const pulseCallers={c: "ac0e61bed8be139c15a4bcfe80bb9930dbdf128bc7de6b801e0414756a9bf36e",cpp: "f91af85a3d05026a4d8e76aed888654271e8314dc9a5b6b011191df61745d16d"};
export const pulseCmake={c: "74efdd1bb1043e0740546989c6d3c5d45fd09515f7d9796b03cfc386c001c88c",cpp: "bbd931a0be89f2ae4f44a26c44c4c39c4f6dd64363303f9213bb22ec76caa9d7"};
export const pulseOutput={c: "installed C tasks and demand-driven streams: ok\n",cpp: "installed C++20 tasks, coroutines and pull streams: ok\n"};
const libs=["liblbc_pulse.so","liblean_bridge_native.so","libleanshared.so"],hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
export const pulseSites=["async-iterator","cancellation","task"];
/**
 * Read the pinned downstream app and its real build project, never an executable supplied by the upload.
 *
 * @param host - C or C++.
 * @param read - Immutable Git source reader.
 */
export function pulseClient(host,read)
{
	assert.ok(Object.hasOwn(pulseTrees,host));const prefix="tests/fixtures/"+host+"-lean-tasks/";
	const caller=read(prefix+"consumer."+host),cmake=read(prefix+"CMakeLists.txt");assert.equal(sha256(caller),pulseCallers[host]);assert.equal(sha256(cmake),pulseCmake[host]);
	return {caller,project: {source: cmake.toString(),target: host==="c"?"installed-task":"consumer"}};
}
/**
 * Authenticate the complete SDK, including the shipped API and its compiler witness.
 *
 * @param dir - Pass/route/host evidence.
 * @param host - Expected host.
 * @param route - Author selection.
 * @param blobs - First pass's handoff on offline replay.
 */
export async function inspectPulseSdk(dir,host,route,blobs=join(dir,"handoff"))
{
	const tree=pulseTrees[host][route],profile="native-"+host+"-task-v1",stem="pulse-1.0.0-"+host;
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json"),artifactRoot: blobs});assert.equal(receipt.packages.length,1);
	const [pkg]=receipt.packages,[archive]=pkg.artifacts;
	assert.deepEqual([receipt.source.treeSha256,receipt.component.id,pkg.role,pkg.name,pkg.version,pkg.target,pkg.ecosystem,pkg.profile,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,archive.path],[tree,"pulse@1.0.0","component","pulse","1.0.0",host,host,profile,"embedded",[],1,"archives/"+stem+".tar.gz"]);
	assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: pulseBinding,runtimeIdentity: pkg.runtimeIdentity}]);
	const bytes=await readFile(join(blobs,archive.path)),files=readClosedPackageTarGz(bytes,{root: stem}),raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw);
	assert.deepEqual([m.kind,m.name,m.version,m.ecosystem,m.profile,m.glibcMinimumVersion,m.cmakePackage,m.cmakeTarget,m.pkgConfig,m.runtimeIdentity,m.bindingIrSha256],["lean-bridge-native-c-package","pulse","1.0.0",host,profile,"2.38","LeanBridgeLbcPulse","LeanBridge::lbc_pulse","pulse",pkg.runtimeIdentity,pulseBinding]);
	assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
	for(const [file,id] of Object.entries(m.files))
	{const b=files.get(file);assert.deepEqual(id,{bytes: b.length,sha256: sha256(b)},file);}
	const get=n=>files.get("share/lean-bridge/"+n),api=await readFile(join(dir,"binding-ir.json")),elab=await readFile(join(dir,"host-export-evidence.json"));
	assert.deepEqual(api,get("binding-ir.json"));assert.equal(api.toString(),canonicalJson(pulseReview()));assert.deepEqual(elab,get("elaboration.json"));
	const e=JSON.parse(elab);assert.deepEqual([e.sourceTreeSha256,e.reviewedSourceSha256,e.interfaces.filter(i=>i.module==="Pulse").map(i=>i.sourceSha256)],[tree,route==="reviewed"?pulseDocument:null,["ba309e3bc182abd9d6f63c0a6f39ebfd00c2b9b1070c2b7486cde5ae20f1e86c"]]);
	hex(e.compilerSha256);hex(e.extractorSha256);assert.equal(sha256(get("runtime.json")),pkg.runtimeIdentity);hex(m.componentIdentity);
	const selected=Object.fromEntries(libs.map(n=>[n,m.files["lib/"+n].sha256]));
	const row={profile: host,path: route==="ordinary"?"ordinary-source":"reviewed-ir",tree,receipt: result.receiptSha256,archive,binding: pulseBinding,runtime: pkg.runtimeIdentity,manifest: sha256(raw),header: sha256(files.get("include/lbc_pulse."+(host==="cpp"?"hpp":"h"))),component: m.componentIdentity,elaboration: sha256(elab),caller: pulseCallers[host],cmake: pulseCmake[host],libraries: libs,selected,checks: 1,stdout: sha256(pulseOutput[host])};
	files.clear();return {row,bytes};
}
/**
 * Count the three exercised delivery signatures per host and author. Exclude synchronous IO and EIO claims.
 *
 * @param rows - Four inspected packages.
 * @param trials - Both independently built and moved pairs of downstream clients.
 */
export function pulsePositions(rows,trials)
{
	assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);assert.equal(new Set(rows.map(r=>r.receipt)).size,4);assert.equal(new Set(rows.map(r=>r.runtime)).size,1);
	assert.deepEqual(Object.keys(trials).sort(),["first","second"]);for(const pass of Object.values(trials))assert.equal(pass.length,4);
	const ids=[];let i=0;
	for(const route of ["ordinary","reviewed"])for(const host of ["c","cpp"])
	{
		const r=rows[i],path=route==="ordinary"?"ordinary-source":"reviewed-ir";
		assert.deepEqual([r.profile,r.path,r.tree,r.binding,r.caller,r.cmake,r.stdout,r.checks,r.libraries,r.archive.path],[host,path,pulseTrees[host][route],pulseBinding,pulseCallers[host],pulseCmake[host],sha256(pulseOutput[host]),1,libs,"archives/pulse-1.0.0-"+host+".tar.gz"]);
		assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);assert.deepEqual(Object.keys(r.selected).sort(),libs);
		for(const id of [r.receipt,r.runtime,r.component,r.header,r.manifest,r.elaboration,r.archive.sha256,...Object.values(r.selected)])hex(id);
		for(const pass of Object.values(trials))checkValueTrial(pass[i],r,"pulse",r.selected);
		for(const shape of pulseSites)ids.push([host,shape,path,"signature"].join("/"));i++;
	}
	return ids.sort();
}

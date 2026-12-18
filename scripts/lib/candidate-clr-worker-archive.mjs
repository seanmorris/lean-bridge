/** @file Open the exact turnkey NuGet worker, including its assembly, host registry and public Lean interface. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {clrWorkerPublicContract,clrWorkerReview} from "./candidate-clr-worker-witness.mjs";
/**
 * Inspect the NuGet worker packages for one author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inspect - Inspect the recorded producer output.
 */
export async function clrWorkerArchive(root,route,inspect)
{
	assert.ok(["ordinary","peer","reviewed"].includes(route));const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	const name=route==="peer"?"Acme.Peer":"Acme.Workshop";assert.equal(receipt.packages.length,1);const [p]=receipt.packages;
	assert.deepEqual([p.name,p.version,p.profile,p.role,p.target,p.ecosystem,p.runtimeDelivery,p.requires],[name,"1.0.0","native-dotnet-task-v1","component","nuget","nuget","embedded",[]]);
	assert.equal(p.artifacts.length,1);const [a]=p.artifacts;assert.equal(a.path,"archives/"+name+".1.0.0.nupkg");
	const bytes=await readFile(join(root,a.path));assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);const files=readClosedPackageZip(bytes),get=k=>{assert.ok(files.has(k),k);return files.get(k);};
	const inside="lean-bridge/",manifest=get(inside+"package-receipt.json"),m=JSON.parse(manifest);assert.equal(manifest.toString(),canonicalJson(m));
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),inside+"package-receipt.json"].sort());for(const [k,v] of Object.entries(m.files))
	{const b=get(k);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)});}
	const ir=await readFile(join(root,"binding-ir.json")),evidence=await readFile(join(root,"host-export-evidence.json")),api=JSON.parse(ir),e=JSON.parse(evidence);
	assert.deepEqual(get(inside+"binding-ir.json"),ir);assert.deepEqual(get(inside+"elaboration.json"),evidence);
	assert.deepEqual([m.kind,m.profile,m.name,m.version,m.glibcMinimumVersion,m.sdk],["lean-bridge-native-dotnet-task",p.profile,name,p.version,"2.38","8.0.424"]);
	assert.deepEqual([m.bindingIrSha256,m.runtimeIdentity,m.sourceTreeSha256],[hostPublicHash(api),p.runtimeIdentity,receipt.source.treeSha256]);
	assert.equal(sha256(get(inside+"runtime.json")),p.runtimeIdentity);assert.equal(e.sourceTreeSha256,m.sourceTreeSha256);assert.equal(e.selection.dotnetTaskObjects,true);
	assert.equal(e.reviewedSourceSha256,route==="reviewed"?clrWorkerReview:null);if(route!=="peer")assert.equal(sha256(ir),clrWorkerReview);
	const dll="lib/net8.0/"+m.assembly+".dll";assert.deepEqual(get(dll).subarray(0,2),Buffer.from("MZ"));
	inspect?.({api,evidence: e,files,manifest: m});
	for(const x of [m.hostDomain,m.resourceLedger])
	{const b=get("runtimes/linux-x64/native/"+x.library);assert.equal(sha256(b),x.sha256);assert.equal(b.readUInt32BE(0),0x7f454c46);}
	return {route,receipt: result.receiptSha256,archive: a,tree: m.sourceTreeSha256,binding: m.bindingIrSha256,publicIr: sha256(ir),elaboration: sha256(evidence),manifest: sha256(manifest),runtime: m.runtimeIdentity,component: m.componentIdentity,dll: sha256(get(dll)),domain: m.hostDomain,ledger: m.resourceLedger,contract: clrWorkerPublicContract(api)};
}

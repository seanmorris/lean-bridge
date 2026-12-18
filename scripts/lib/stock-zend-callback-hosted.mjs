/** @file Admit only the complete terminal hosted continuation, preserving its three explicitly local controls. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {inspectWasmArchiveMembers} from "./candidate-php-wasm-installed.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {callbackCompilerPins,callbackCompilerPacket} from "./stock-zend-callback-evidence.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stockCallbackHost={verifier: "ff75843813c68f1e64ea9bdab97f87e418dbb4ce",run: 49421118392,job: 152121490024};
/**
 * Require both completed suite receipts in their actual collection order.
 *
 * @param events - Timestamp-stripped terminal runner output.
 */
function checkStockOrder(events)
{
	const found=events.filter(e=>e.startsWith("Verified independently installed callback suite "));assert.equal(found.length,2);const comparison={};for(const [i,s]of ["fin","subtype"].entries())
	{
		const m=/^Verified independently installed callback suite ([a-f0-9]{64}) \(([46]) exact positions\)$/u.exec(found[i]);assert.ok(m);assert.equal(Number(m[2]),s==="fin"?6:4);comparison[s]=m[1];
	}return {series: {},comparison};
}
export const stockCallbackHostSpec={
	verifier: stockCallbackHost.verifier
	, workflow: "stock-zend-callbacks.yml"
	, tag: "ci/vo1224-stock-zend-callbacks/"
	, title: "Finish five source-free callback author installations"
	, groups: ["receipt"]
	, steps: [
		"Check out the exact verifier and retained compiler evidence"
		, "Check out immutable original sources for authentication only"
		, "Check out immutable repaired sources for authentication only"
		, "Prepare downstream npm Composer and Chromium tools only"
		, "Reauthenticate original and repaired archives without compiling"
		, "Finish the remaining original Subtype author installation"
		, "Install both repaired Fin authors and qualify six exact sites"
		, "Install both repaired Subtype authors and qualify four exact sites"
		, "Retain complete and partial source-free installed callback evidence"
	]
	, uploads: {receipt: ["stock-zend-callbacks-",128]}
	, checkOrder: checkStockOrder
};
/** Revalidate first-attempt terminal status, the exact workflow/tag and original upload event before opening its archive. */
export const fetchStockCallbackHost=()=>fetchCandidateTrialOrigin(stockCallbackHostSpec,stockCallbackHost);
/**
 * Require the actual complete sixty-four-test compiler preflight, not an incomplete successful-looking tail.
 *
 * @param raw - Full retained TAP bytes from the hosted preflight.
 */
export function checkCallbackCompilerTap(raw)
{
	const text=raw.toString();assert.ok(text.startsWith("TAP version 13\n"));assert.doesNotMatch(text,/^not ok /mu);assert.deepEqual([...text.matchAll(/^ok (\d+) - /gmu)].map(m=>Number(m[1])),Array.from({length: 64},(_,i)=>i+1));for(const line of ["1..64","# tests 64","# pass 64","# fail 0","# skipped 0","# todo 0"])
	{assert.equal(text.split("\n").filter(s=>s===line).length,1,line);}
}
/**
 * Reopen every actual package member and its metadata without reconstructing compiler outputs or executable reports.
 *
 * @param handoff - Actual retained three-archive handoff.
 * @param row - Independently pinned complete compiler record for this author.
 * @param pass - First or second actual cold build.
 * @param repaired - Whether the compiler record is from the repaired product.
 */
export async function reopenStockCallbackHandoff(handoff,row,pass,repaired)
{
	const release=repaired?row.release:row.trials[pass].release,{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),p=row.packages.zend,all={},files={};assert.equal(result.receiptSha256,release.receipt);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["api","component","runtime"]);await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);for(const pkg of receipt.packages)
	{
		const [a]=pkg.artifacts;assert.deepEqual(a,release.archives[pkg.role]);assert.equal(a.sha256,p.archives[pkg.role]);assert.deepEqual({name: pkg.name,version: pkg.version},p.coordinates[pkg.role]);const raw=await readFile(join(handoff,a.path));files["archives/"+a.path.split("/").at(-1)]={bytes: raw.length,sha256: sha256(raw)};assert.equal(p.locks[pkg.role],pkg.role==="api"?createHash("sha1").update(raw).digest("hex"):"sha512-"+createHash("sha512").update(raw).digest("base64"));all[pkg.role]=pkg.role==="api"?readClosedPackageZip(raw):readClosedPackageTarGz(raw,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});const prefix=pkg.role==="api"?"composer":pkg.role+"/package";for(const [path,bytes]of all[pkg.role])files[prefix+"/"+path]={bytes: bytes.length,sha256: sha256(bytes)};
	}assert.equal(hash(files),p.fileSet);const set={npmSettings: p.coordinates.component,composerSettings: p.coordinates.api,componentIdentity: p.component,loaderIdentity: p.loader,runtimeIdentity: p.runtime},opened=inspectWasmArchiveMembers(all,{packages: receipt.packages,modelSha256: release.model,bindingIrSha256: release.binding},set);assert.deepEqual(opened.libs,p.libs);assert.equal(hash(opened.manifest),p.component);const actualModel=repaired?row.builds[pass==="first"?0:1].data.model:row.models[pass];assert.deepEqual(opened.modelRaw,Buffer.from(canonicalJson(actualModel)));const inventory=JSON.parse(all.component.get("compiled/artifacts.json"));for(const [path,id]of Object.entries(inventory.files))
	{const raw=all.component.get("compiled/"+path);assert.ok(raw,path);assert.deepEqual({bytes: raw.length,sha256: sha256(raw)},id,path);}assert.equal(sha256(all.component.get("compiled/metadata.json")),opened.manifest.metadataSha256);return {receipt: result.receiptSha256,files: hash(files),libraries: opened.libs};
}
/**
 * Verify a fresh retained staging directory against the full separately committed compiler packets.
 *
 * @param root - Authenticated original hosted continuation ZIP root.
 */
export async function reopenStockCallbackPackets(root)
{
	const pins=callbackCompilerPins(),packet=callbackCompilerPacket();let handoffs=0;for(const mode of ["control","repair"])
	{
		const dir=join(root,mode),raw=await readFile(join(dir,"origin.json"));assert.equal(sha256(raw),pins.provenance[mode].stage);assert.deepEqual(JSON.parse(raw),packet[mode]);for(const suite of ["fin","subtype"])for(const route of ["ordinary-source","reviewed-ir"])
		{
			const row=packet[mode].records[suite][route],folder=join(dir,suite,route);assert.deepEqual(await readFile(join(folder,"record.json")),Buffer.from(canonicalJson(row)));for(const pass of ["first","second"])
			{await reopenStockCallbackHandoff(join(folder,pass,"handoff"),row,pass,mode==="repair");handoffs++;}
		}
	}assert.equal(handoffs,16);return handoffs;
}

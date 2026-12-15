/** @file Check paired worker clients against their installed runtime. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkPairedWorkerInstall,qualifyPairedWorkerInstall,repairedWorkerInstalls,installedPairedWorkerPositions} from "../scripts/lib/repaired-paired-worker-installs.mjs";
import {originalNativeWorker} from "../scripts/lib/repaired-native-worker-builds.mjs";
const controls={c: "9237b830876c90ed0346674a9ec656d06c6ea988bd7397a11cd75bca05e59360",cpp: "815cde613ec8ccdb25e38432893732392a02789d73d90d854a1d6373b6aa0c99"};
for(const [h,digest] of Object.entries(controls))test(h+" worker install requires two distinct SDKs, both link orders and intact clients after relocation",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-host-worker-"+h+"-install-control.json",import.meta.url));
	assert.equal(sha256(raw),digest);const r=JSON.parse(raw),old=await originalNativeWorker(h);
	assert.deepEqual(await checkPairedWorkerInstall(h,old,r),old.positions);
	for(const change of [
		v=>v.pairs[1]=v.pairs[0]
		, v=>v.pairs[0].peer=v.pairs[0].row.receipt
		, v=>v.pairs[2].route="ordinary"

		, v=>v.pairs[0].trial.installed.pkg.componentOrder.reverse()
		, v=>delete v.pairs[0].trial.reoccupied.config
		, v=>delete v.pairs[1].trial.relocated.pkg.providers
		, v=>v.compiler.sha256="0".repeat(64)]){
		const changed=structuredClone(r);change(changed);await assert.rejects(checkPairedWorkerInstall(h,old,changed));
		}
});
for(const [host,pin] of Object.entries(repairedWorkerInstalls))test(host+" repaired workers can't claim earlier evidence or count link orders as extra cases",async()=>{
	const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url));
	const load=async f=>JSON.parse(await bytes("native-host-worker-"+host+"-"+f+".json"));
	const ids=await installedPairedWorkerPositions(host,bytes,new Set());assert.equal(ids.length,4);
	const [control,producer,repaired]=await Promise.all(["install-control","producer","installs"].map(load));
	const check=(p,r,used=new Set())=>qualifyPairedWorkerInstall(host,control,p,r,pin.hosted,used);
	await assert.rejects(check(producer,repaired,new Set([ids[0]])),/already credited/u);
	await assert.rejects(check(await originalNativeWorker(host),control));await assert.rejects(check(producer,control));
	const wrong=structuredClone(producer);wrong.hosted.upload++;await assert.rejects(check(wrong,repaired));
	for(const edit of [r=>r.pairs.shift(),r=>r.pairs[0].peer=r.pairs[0].row.receipt,r=>r.pairs[3].trial.reoccupied.config.componentOrder.reverse()])
{
		const bad=structuredClone(repaired);edit(bad);await assert.rejects(check(producer,bad));
}
});

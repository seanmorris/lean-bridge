/** @file Check Gauge calls against installed release packages. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalGaugeSdk} from "../scripts/lib/repaired-gauge-builds.mjs";
import {checkGaugeInstalls,qualifyGaugeReleases} from "../scripts/lib/repaired-gauge-installs.mjs";
test("original Gauge field SDKs require all four stock installs, both link methods and correct post-move provider initialization",async()=>{
	const h=await originalGaugeSdk(),bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-gauge-install-control.json",import.meta.url));
	assert.equal(sha256(bytes),"7688ec9614f4cb1f1060d464f559cc532b51dab5a59de2fb0913fdbd20eaa008");const r=JSON.parse(bytes);
	assert.deepEqual(await checkGaugeInstalls(h,r),h.positions);
	for(const edit of [
		x=>x.applications.pop()
		, x=>x.compilers.c.sha256=x.compilers.cpp.sha256
		, x=>x.hosted.upload++
		, x=>x.applications[1].trial.archive=x.applications[0].trial.archive
		, x=>delete x.applications[3].trial.reoccupied.config
		, x=>x.applications[0].trial.relocated.pkg.providers=x.applications[0].trial.installed.pkg.providers
		, x=>x.applications[2].trial.buildTree.componentOrder.pop()]){
		const bad=structuredClone(r);edit(bad);await assert.rejects(checkGaugeInstalls(h,bad));
		}
});
test("Gauge field credit requires the repaired upload and independently observed owners on both installed link interfaces",async()=>{
	const read=async name=>JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-gauge-"+name+".json",import.meta.url)));
	const [control,producer,receipt]=await Promise.all(["install-control","producer","installs"].map(read));
	const check=(p,r,existing=new Set())=>qualifyGaugeReleases(control,p,r,existing);
	const ids=await check(producer,receipt);assert.equal(ids.length,4);
	await assert.rejects(check(producer,receipt,new Set([ids[3]])),/already credited/u);
	await assert.rejects(check(await originalGaugeSdk(),control));
	for(const edit of [r=>r.hosted.upload++,r=>r.applications[1].trial.relocated.config.componentOrder.pop(),r=>delete r.applications[2].trial.reoccupied.pkg])
{
		const changed=structuredClone(receipt);edit(changed);await assert.rejects(check(producer,changed));
}
});

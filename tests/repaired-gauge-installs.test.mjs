import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalGaugeSdk} from "../scripts/lib/repaired-gauge-builds.mjs";
import {checkGaugeInstalls} from "../scripts/lib/repaired-gauge-installs.mjs";
test("original Gauge field SDKs require all four stock installs, both link methods and correct post-move provider initialization",async()=>{
	const h=await originalGaugeSdk(),bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-gauge-install-control.json",import.meta.url));
	assert.equal(sha256(bytes),"7688ec9614f4cb1f1060d464f559cc532b51dab5a59de2fb0913fdbd20eaa008");const r=JSON.parse(bytes);
	assert.deepEqual(await checkGaugeInstalls(h,r),h.positions);
	for(const edit of [x=>x.applications.pop(),x=>x.compilers.c.sha256=x.compilers.cpp.sha256,x=>x.hosted.upload++,x=>x.applications[1].trial.archive=x.applications[0].trial.archive,
		x=>delete x.applications[3].trial.reoccupied.config,x=>x.applications[0].trial.relocated.pkg.providers=x.applications[0].trial.installed.pkg.providers,
		x=>x.applications[2].trial.buildTree.componentOrder.pop()]){
		const bad=structuredClone(r);edit(bad);await assert.rejects(checkGaugeInstalls(h,bad));
	}
});

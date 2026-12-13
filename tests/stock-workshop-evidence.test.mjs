import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalHostWorkshops} from "../scripts/lib/repaired-workshop-hosts.mjs";
import {checkStockWorkshops} from "../scripts/lib/stock-workshop-evidence.mjs";
test("independent Workshop installs bind both genuine SDKs, both link interfaces and both component orders",async()=>{
	const old=await originalHostWorkshops();
	const bytes=await readFile(new URL("../docs/evidence/successor-c601940/workshop-build-hosted.json",import.meta.url));assert.equal(sha256(bytes),old.parent);
	const control=JSON.parse(bytes),raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/workshop-stock-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"15ae57bbf715faca5b72a7bcac415188a610bfece927410397b84b377ee894b7");const r=JSON.parse(raw);
	assert.deepEqual(checkStockWorkshops(old,control,control,r),old.positions);
	for(const edit of [v=>v.pairs.pop(),v=>v.pairs[3]=v.pairs[2],v=>v.pairs[0].peerManifest=v.pairs[0].row.manifest,
		v=>v.pairs[1].trial.installed.config.componentOrder.reverse(),v=>delete v.pairs[6].trial.reoccupied.pkg,v=>v.pairs[0].trial.relocated.pkg.providers=v.pairs[0].trial.installed.pkg.providers,
		v=>v.compilers.c.sha256=v.compilers.cpp.sha256,v=>v.origin.run++,v=>v.pairs[0].pass="second"]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>checkStockWorkshops(old,control,control,bad));
	}
});

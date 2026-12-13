import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalVariantBuilds} from "../scripts/lib/repaired-variant-builds.mjs";
import {checkStockVariantInstalls} from "../scripts/lib/stock-variant-evidence.mjs";
test("stock variant clients require all six named SDKs, both linker interfaces and all relocated providers",async()=>{
	const old=await originalVariantBuilds(),raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-variant-stock-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"c7014f28f6957db8ebca7d6e05610fc53c38128eddd51c11d1d5922361bf01e5");const control=JSON.parse(raw);
	assert.deepEqual(checkStockVariantInstalls(old,old,control),old.positions);
	for(const edit of [v=>v.records.splice(2,1),v=>v.records[0].archive=v.records[1].archive,v=>v.records[3].runs[1].rejected=0,
		v=>delete v.records[2].deployment.stages.moved["variant-config"].providers["libgmp.so.10"],v=>v.records[4].deployment.stages.reoccupied=v.records[4].deployment.stages.installed,
		v=>v.records[5].runs[0].loadedLibraries.pop(),v=>v.records[1].deployment.binaries["variant-pkg"]=v.records[1].deployment.binaries["variant-config"]]){
		const bad=structuredClone(control);edit(bad);assert.throws(()=>checkStockVariantInstalls(old,old,bad));
	}
});

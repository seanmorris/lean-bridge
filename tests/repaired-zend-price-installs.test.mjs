/** @file Require authentic npm and Composer builds for PHP-Wasm price applications. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockPriceApplications} from "../scripts/lib/repaired-zend-price-applications.mjs";
import {zendPriceControl} from "../scripts/lib/repaired-zend-price-builds.mjs";
import {checkRepairedPrices,installedZendPricePositions} from "../scripts/lib/repaired-zend-price-inventory.mjs";
const r=await readFile(new URL("../docs/evidence/package-repair-f3376a0/zend-prices-install-control.json",import.meta.url));
const initial=JSON.parse(r),proof=await zendPriceControl(),check=s=>checkStockPriceApplications(s,proof);
test("stock npm and Composer reproduce both price clients in all eight VM configurations after moving",()=>{
	assert.equal(sha256(r),"e73674f10353333a215e621f0392cea0e44fedd25900a29d120f95958f7bd205");check(initial);
});
test("only 16 new public positions follow from both authentic builds and their repaired installed clients",async()=>{
	const read=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url)),[p,s,d]=await Promise.all(["producer","installs","package-delta"].map(async k=>JSON.parse(await read("zend-prices-"+k+".json"))));
	const ids=await installedZendPricePositions(read,new Set());assert.equal(ids.length,16);
	await assert.rejects(()=>installedZendPricePositions(read,new Set([ids[0]])));
	for(const edit of [
		p=>p.groups.original.captures.reverse(),p=>p.log=proof.log
		, (p,s,d)=>d.rows["reviewed-ir"].component.changed["compiled/php-wasm-component.json"].diffs["/phpHeadersSha256"].reverse()
		, (p,s,d)=>delete d.rows["ordinary-source"].api.changed["composer.json"]
		, (p,s)=>s.routes.reviewed=initial.routes.reviewed
	]){
		const args=structuredClone([p,s,d]);edit(...args);assert.throws(()=>checkRepairedPrices(proof,initial,...args));
	}
});
test("price evidence cannot substitute a runtime, an observer, a compiler route, or a loading mode",()=>{
	for(const edit of [
		s=>s.routes.reviewed=s.routes.ordinary
		, s=>s.routes.ordinary.observer.runtimeIdentity=s.routes.ordinary.tree
		, s=>s.routes.reviewed.npm.direct["php-wasm"]="0.1.0"
		, s=>s.routes.ordinary.npm.packages["php-wasm"].files="0".repeat(64)
		, s=>delete s.routes.reviewed.composer.packages["brick/math"]
		, s=>s.routes.ordinary.npm.packages["@example/tariff-quotes"].dependencies={}
		, s=>s.routes.reviewed.clients.application=s.routes.reviewed.clients["installed.mjs"]
		, s=>s.routes.reviewed.stages.relocated=s.routes.ordinary.tree
		, s=>{const st=s.routes.reviewed.stages;st.installed.fields.observations.pop();st.relocated=sha256(canonicalJson(st.installed));}
		, s=>{const st=s.routes.ordinary.stages;st.installed.application.observations[0].result.application[0]="41";st.relocated=sha256(canonicalJson(st.installed));}
	]){
		const bad=structuredClone(initial);edit(bad);assert.throws(()=>check(bad),undefined,String(edit));
	}
});

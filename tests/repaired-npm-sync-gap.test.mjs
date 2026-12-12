/** @file Exercise the actual named npm installations, including Gauge's independent Inspector peer. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {compareNamedGap,syncGapParents} from "../scripts/lib/repaired-npm-gap-deliveries.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url)),raw=read("package-repair-f3376a0/npm-sync-gap-install-controls.json");
test("name-only installs resolve the runtime transitively and reproduce Node, typed, page, React and worker observations",()=>{
	const b=JSON.parse(raw);assert.equal(sha256(raw),"3b827739f4e3c48eea6d158a293e5c8ecc2261ed36d11c82a6e86403e7d37e99");
	assert.equal(b.scope,"historical-named-sync-gap-controls");assert.deepEqual(Object.keys(b.suites).sort(),Object.keys(syncGapParents).sort());
	for(const [module,suite] of Object.entries(b.suites))
	{
		const previous=read("candidate-226b7fe8/npm-"+module.toLowerCase()+".json"),{original}=JSON.parse(previous).local;assert.equal(sha256(previous),suite.parent);
		for(const browser of [false,true])
		{
			const rows=suite[browser?"browser":"node"],check=rows=>compareNamedGap(module,{original,rows},previous,true,browser);check(rows);
			const changes=[
				r=>{r[0].resolved.direct["@lean-bridge/runtime"]=r[0].resolved.packages["@lean-bridge/runtime"].version;}
				, r=>{r[1].resolved.packages["@lean-bridge/runtime"].archive="0".repeat(64);}
				, r=>{r[1].after.js=r[1].after.typed;}
			];
			if(module==="Gauge")changes.push(r=>{delete r[0].resolved.direct["@example/record-peer"];});
			if(browser)changes.push(r=>{delete r[1].engines.webkit;});
			for(const change of changes)
{const bad=structuredClone(rows);change(bad);assert.throws(()=>check(bad));}
		}
	}
});

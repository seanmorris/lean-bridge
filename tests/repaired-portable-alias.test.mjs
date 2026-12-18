/** @file Callback aliases require two distinct public interfaces, both moved calls and real refusal evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {repairedPortableAliasCases} from "../scripts/lib/repaired-portable-alias.mjs";
const read=name=>readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-"+name+".json",import.meta.url));
const parent=read("recursive"),w=JSON.parse(read("alias-callbacks"));
test("the 12 new alias positions come from the same repaired releases on both author routes",()=>{
	const keys=repairedPortableAliasCases(parent,w);assert.deepEqual(keys,w.positions);assert.equal(keys.length,12);
	assert.ok(keys.every(id=>id.includes("/alias/")&&/\/callback-(?:parameter|result)$/u.test(id)));
});
test("valid calls alone cannot replace actual rejected programs or a distinct alias interface",()=>{
	for(const change of [
		r=>{delete r.routes.ordinary.runs.rust.probes;}
		, r=>{r.routes.reviewed.aliases.Plain=r.routes.reviewed.aliases.Alias;}
		, r=>{r.routes.ordinary.runs.rust.probes.result.code=0;}
		, r=>{r.routes.reviewed.runs.ruby.observations.pop();}
		, r=>{r.routes.ordinary.runs.python.reverse();}
		, r=>{r.routes.reviewed.runs.python[0].resolution.requested=[];}
		, r=>{r.routes.reviewed.upload=r.routes.ordinary.upload;}
	]){
		const bad=structuredClone(w);change(bad);assert.throws(()=>repairedPortableAliasCases(parent,bad));
	}
});

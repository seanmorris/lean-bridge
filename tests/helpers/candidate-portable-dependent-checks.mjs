/** @file Count portable dependent signatures once across host versions and relocations. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {portableDependentKeys,addPortableDependentCells} from "../../scripts/lib/candidate-portable-dependent-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("portable-dependent")),ledger=JSON.parse(read("ledger"));
test("two Python floors and multiple relocations do not increase six public dependent-signature claims",()=>{
	const exact=new Map();assert.equal(addPortableDependentCells(exact,ledger,read),6);
	assert.deepEqual([...exact.keys()].sort(),["python","ruby","rust"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/dependent/"+r+"/signature")));
	const already=new Map([[portableDependentKeys(r).at(-1),"previous"]]);assert.throws(()=>addPortableDependentCells(already,ledger,read));assert.equal(already.size,1);
});
test("the wrong earlier parameter, missing Python interpreter, substituted Cargo registry, or incorrect relocated result invalidates the claim",()=>{
	for(const mutate of [
		x=>{x.contract["DependentFin.label"].parameters[2].parameter=0;}
		, x=>{x.records["ordinary-source"].second.trial.clients.python.pop();}
		, x=>{for(const p of Object.values(x.records["ordinary-source"]))p.trial.clients.rust[0].registry="b".repeat(64);}
		, x=>{x.records["reviewed-ir"].second.trial.clients.ruby[0].observations[1].outputs[1]="unexpected";}
		, x=>{x.records["reviewed-ir"]=x.records["ordinary-source"];}
		, x=>{x.hosted.uploads.control=x.hosted.uploads["first-reviewed"];}
	]){const c=structuredClone(r);mutate(c);assert.throws(()=>portableDependentKeys(c));}
});

/** @file Validate the package and relocation evidence for managed dependent signatures. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {managedDependentKeys,addManagedDependentCells} from "../../scripts/lib/candidate-managed-dependent-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("managed-dependent")),ledger=JSON.parse(read("ledger"));
test("four package handoffs and their two relocated callers admit exactly six live-bound signatures",()=>{
	const cells=new Map();assert.equal(addManagedDependentCells(cells,ledger,read),6);
	assert.deepEqual([...cells.keys()].sort(),["dotnet","java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(a=>h+"/dependent/"+a+"/signature")));
	const partial=new Map([[managedDependentKeys(r).at(-1),"previous"]]);assert.throws(()=>addManagedDependentCells(partial,ledger,read));assert.equal(partial.size,1);
});
test("a copied route, a fixed bound, or a different restored artifact invalidates the complete claim",()=>{
	for(const change of [
		x=>{x.records["reviewed-ir"].second=x.records["ordinary-source"].second;}
		, x=>{x.contract["DependentFin.label"].parameters[2].parameter=0;}
		, x=>{x.records["ordinary-source"].first.trial.clients.kotlin.resolution.pom="f".repeat(64);}
		, x=>{x.records["reviewed-ir"].second.trial.clients.dotnet.observations[1].relocated="no bounds check";}
		, x=>{x.groups["ordinary-source"].trials.reverse();}
		, x=>{x.hosted.uploads["second-reviewed"]=x.hosted.uploads["first-reviewed"];}
	]){const bad=structuredClone(r);change(bad);assert.throws(()=>managedDependentKeys(bad));}
});

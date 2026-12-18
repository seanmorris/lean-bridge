/** @file Check atomic admission of managed default-argument signatures. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {addManagedDefaultCells,managedDefaultKeys} from "../../scripts/lib/candidate-managed-defaults-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("managed-defaults")),ledger=JSON.parse(read("ledger"));
test("six managed signatures, no partial insertion on a duplicate",()=>{
	const keys=["dotnet","java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(a=>h+"/optional-parameter/"+a+"/signature")),cells=new Map();
	assert.equal(addManagedDefaultCells(cells,ledger,read),6);assert.deepEqual([...cells.keys()].sort(),keys);
	const dupe=new Map([[managedDefaultKeys(r).at(-1),"prior"]]);assert.throws(()=>addManagedDefaultCells(dupe,ledger,read));assert.equal(dupe.size,1);
});
test("a different compiler file, lost explicit-none behavior, swapped JAR, or unmatched build invalidates the claim",()=>{
	for(const change of [
		x=>{const n=x.records.ordinary.first.trial.clients.kotlin.negative;n.diagnostic=n.diagnostic.replaceAll("consumer.kt","unrelated.kt");}
		, x=>{x.contract.present=x.contract.maybe;}
		, x=>{x.records.reviewed.second.packages.maven.archive=x.records.ordinary.second.packages.maven.archive;}
		, x=>{x.records.ordinary.first.trial.clients.dotnet.observations[1].relocated="7\n";}
		, x=>{x.records.reviewed.second.trial.release.component.authenticatedDefaults=6;}
		, x=>{x.records.reviewed.first.trial.clients.java.resolution.pom="a".repeat(64);}
		, x=>{x.groups.ordinary.trials.reverse();}
		, x=>{x.hosted.uploads["second-reviewed"]=x.hosted.uploads["first-reviewed"];}
	]){const v=structuredClone(r);change(v);assert.throws(()=>managedDefaultKeys(v));}
});

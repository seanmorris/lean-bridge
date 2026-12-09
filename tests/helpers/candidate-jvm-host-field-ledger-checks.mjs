import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addJvmHostFieldCells,jvmHostFieldKeys} from "../../scripts/lib/candidate-jvm-host-field-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),base=JSON.parse(read("jvm-host-fields"));
test("resolve and run both original JVM clients on each route before crediting exactly four field positions",()=>{
	const cells=new Map();assert.equal(addJvmHostFieldCells(cells,ledger,read),4);
	assert.deepEqual([...cells.keys()],["java","kotlin"].flatMap(h=>["ordinary-source","reviewed-ir"].map(r=>h+"/host-object/"+r+"/field")));
	const clash=new Map([[...cells.entries()].at(-1)]);assert.throws(()=>addJvmHostFieldCells(clash,ledger,read));assert.equal(clash.size,1);
});
test("a copied JAR, missing Kotlin rejection, or changed return identity fails even after rehashing trial reports",()=>{
	for(const mutate of [i=>{i.resolvedPom="9".repeat(64);},i=>{i.rejections.pop();},i=>{i.observations.InstalledKt=i.observations.Installed;},i=>{i.secondMove=false;}]){
		const r=structuredClone(base);
		for(const t of r.trials){const i=r.installs[t.pass].reviewed;mutate(i);t.results.reviewed.install=sha256(canonicalJson(i));}
		const {schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;r.comparison=sha256(canonicalJson({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
		assert.throws(()=>jvmHostFieldKeys(r));
	}
});

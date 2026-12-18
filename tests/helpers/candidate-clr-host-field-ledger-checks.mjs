/** @file Count the two CLR host fields without counting callbacks. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addClrHostFieldCells,clrHostFieldKeys} from "../../scripts/lib/candidate-clr-host-field-cells.mjs";
const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("clr-host-fields"));
test("two CLR field positions, with no callback credit and no partial updates",()=>{
	const m=new Map();assert.equal(addClrHostFieldCells(m,ledger,read),2);
	assert.deepEqual([...m.keys()],["dotnet/host-object/ordinary-source/field","dotnet/host-object/reviewed-ir/field"]);
	const colliding=new Map([[...m.entries()][1]]);assert.throws(()=>addClrHostFieldCells(colliding,ledger,read));assert.equal(colliding.size,1);
	assert.equal(addClrHostFieldCells(new Map(),{},read),0);
});
test("matching rehashed CLR build summaries cannot replace SDK-free relocation, identity, or the selected NuGet archive",()=>{
	for(const mutate of [
		p=>{p.sdkFree=false;},p=>{p.secondMove=false;},p=>{p.restored="9".repeat(64);}
		, p=>{p.archiveContents.sites.fields=["sample","sequence"];}
		, p=>{p.archiveContents.bindings="f".repeat(64);}
		, p=>{delete p.native["runtimes/linux-x64/native/libleanshared.so"];} ]){
		const r=structuredClone(base);for(const t of r.trials)mutate(t.packs.reviewed);
		const {schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;r.comparison=sha256(canonicalJson({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
		assert.throws(()=>clrHostFieldKeys(r));
		}
});

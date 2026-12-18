/** @file Distinguish product identity, guest identity and actual WIT error or delivery behavior. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {checkWorkshopEffects,witObjectReportPositions} from "../scripts/lib/successor-wit-object-reports.mjs";
import {workshopDiagnostic} from "../scripts/lib/workshop-diagnostic.mjs";
import {workshopProduct} from "../scripts/lib/wit-object-product.mjs";

const read=async n=>JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/wit-"+n+".json",import.meta.url)));
const controls=async()=>{
	const i=await read("immediate"),d=await read("delivery");
	return Object.fromEntries(["ordinary","reviewed"].map(r=>{
		const immediate=i.routes[r].results;
		for(const [k,v] of Object.entries(immediate))if(v.diagnostic)v.diagnostic=workshopDiagnostic(k,v.diagnostic);
		return [r,{immediate,delivery: d.routes[r].results}];
	}));
};
test("the prior WIT consumer identifies 20 Workshop positions and two Meters fields but cannot certify the successor",async()=>{
	for(const [suite,size] of [["exchange",20],["meters",2]])
	{
		const {author,installed}=await read(suite+"-local");if(suite==="exchange")installed.effects=await controls();
		const ids=await witObjectReportPositions(suite,author,author,installed,installed);
		assert.equal(new Set(ids).size,size);
		await assert.rejects(witObjectReportPositions(suite,author,author,installed,installed,"--successor"));
	}
	assert.throws(()=>workshopProduct("HEAD"));
});
test("effects require the right guest, cancellation value, failure layer and author route",async()=>{
	for(const corrupt of [
		r=>{delete r.reviewed;},r=>{r.ordinary.delivery.cancel.observation=0;}
		, r=>{r.ordinary.immediate.original.guest="0".repeat(64);}
		, r=>{r.ordinary.immediate["provider-trap"].diagnostic=r.ordinary.immediate["wrong-import"].diagnostic;}
		, r=>{r.ordinary.delivery["wrong-close-count"].exit=0;}
	]){
		const r=await controls();corrupt(r);await assert.rejects(checkWorkshopEffects(r));
	}
	const {routes}=await read("immediate"),message=routes.ordinary.results["provider-trap"].diagnostic;
	assert.deepEqual(workshopDiagnostic("provider-trap",message),workshopDiagnostic("provider-trap",message.replace(/0x[0-9a-f]+/gu,"0x1234")));
	assert.throws(()=>workshopDiagnostic("provider-trap",message.replace("!read","!write")));
});

/** @file Check attribution separately from the hosted downstream programs that actually exercise the SDKs. */
import assert from "node:assert/strict";
import test from "node:test";
import {leasedClosureFieldReviewedIr} from "./helpers/owned-aggregate-fixture.mjs";
import {tariffFieldSites,tariffOrigin,tariffTrialInputs} from "../scripts/lib/successor-tariff-fields.mjs";

const ir=()=>leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true});
test("Tariff proof of placement requires an actual function field, borrowed visitor argument and leased callback result",()=>{
	assert.deepEqual(tariffFieldSites(ir()),["callback/field","closure/field","closure/parameter","closure/callback-parameter","closure/callback-result"]);
	for(const corrupt of [
		r=>{r.types.find(t=>t.name==="Tariff").fields[0].type={kind: "primitive",name: "uint32"};}
		, r=>{const d=r.declarations.find(d=>d.name==="visitApplicationQuote");r.types.find(t=>t.id===d.parameters[1].type.id).callable.parameters[0].ownership="lease";}
		, r=>{const d=r.declarations.find(d=>d.name==="stagedQuote");r.types.find(t=>t.id===d.parameters[0].type.id).callable.result.type={kind: "primitive",name: "uint32"};}
	]){const model=ir();corrupt(model);assert.throws(()=>tariffFieldSites(model));}
});
test("six real archives, two author routes, three different public interfaces and the original providers",async()=>{
	const parent=await tariffOrigin(),callers=new Set(),archives=new Set();
	for(const [i,p] of parent.rows.entries())
	{
		const {row,caller,selected}=await tariffTrialInputs(parent,i,"first");
		callers.add(row.caller);archives.add(row.archive.sha256);
		assert.deepEqual(await tariffTrialInputs(parent,i,"second"),{row,caller,selected});
		assert.equal(row.libraries.includes("libwasmtime.so"),p.host==="wit-wasi");
		assert.equal(caller.toString().startsWith("#define TARIFF_WIT 1"),p.host==="wit-wasi");
	}
	assert.equal(callers.size,3);assert.equal(archives.size,6);
});

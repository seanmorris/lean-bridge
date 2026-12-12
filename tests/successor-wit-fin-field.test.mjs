/** @file A Fin record witness must bind the specific public field rather than any refinement on the record. */
import assert from "node:assert/strict";
import test from "node:test";
import {finFieldContract,finFieldWitSuite as suite} from "../scripts/lib/successor-wit-fin-field.mjs";

test("Tile.digit, not Tile.count, carries the bound enforced by bump",async()=>{
	const ir=suite.review(),site=finFieldContract(ir);assert.deepEqual(site,{record: "lean:FinRecords.Tile",declaration: "lean:FinRecords.bump",member: "digit",refinement: {kind: "fin",bound: "5"}});
	const tile=ir.types.find(t=>t.id===site.record);tile.source.extensions["lean-lang.org/nominal-refinements"].fields.reverse();assert.throws(()=>finFieldContract(ir));
	const {original}=await suite.programs();assert.ok(original.toString().includes('rejected("bump", &arg, "arg0.digit is not below its Fin 5 bound")'));
	assert.deepEqual(suite.parseOutput("fin-record-ok:2056\n"),{checks: 2056});assert.throws(()=>suite.parseOutput("fin-record-ok:2000\n"));
});
test("the textual Tile alias and binary Tile record must expose the same two limb-list fields",()=>{
	const tile={name: "tile",kind: {record: {fields: [{name: "digit",type: 1},{name: "count",type: 0}]}}};
	const types=[{kind: {list: "u32"}},{kind: {type: 0}},tile,{name: "tile",kind: {type: 2}}];
	const doc={types,interfaces: ["native","api"].map((name,i)=>({name,functions: {bump: {kind: "freestanding",params: [{type: i+2}],result: i+2}}}))};
	suite.signatures(doc);types[0].kind={list: "u8"};assert.throws(()=>suite.signatures(doc));
});

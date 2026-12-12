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

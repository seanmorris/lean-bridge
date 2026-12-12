/** @file Even when their public npm names match, input-bearing and result-only packages are not interchangeable. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {nestedCheckedRecordReview} from "./helpers/nested-checked-record-fixture.mjs";
import {nestedNamedSelection,nestedNamedSites} from "../scripts/lib/successor-npm-nested-contract.mjs";
import {namedNestedInputs} from "../scripts/lib/successor-npm-nested-clients.mjs";
import {namedDirectProofInputs} from "../scripts/lib/successor-npm-direct-proof-clients.mjs";

test("an output-only npm record archive cannot qualify an input or a Fin-field rejection",()=>{
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		const original=nestedCheckedRecordReview("full"),out=nestedCheckedRecordReview("result-only");
		assert.ok(nestedNamedSites("nested-full",path,original).includes("first.arg0"));
		assert.deepEqual(nestedNamedSites("nested-result-only",path,out),["produceOption.result?","produceArray.result[*]"]);
		assert.equal(nestedNamedSelection("nested-result-only",path).outcome.rejections,0);
		assert.throws(()=>nestedNamedSites("nested-full",path,out));assert.throws(()=>nestedNamedSites("nested-result-only",path,original));
		const packet=original.types.find(v=>v.name==="Packet");packet.source.extensions["lean-lang.org/nominal-refinements"].fields[0].bound="9";
		assert.throws(()=>nestedNamedSites("nested-full",path,original));
	}
});
test("original Lean, JS and the separately compiled strict callers are fixed independently for the two contracts",async()=>{
	const blob=p=>readFileSync(new URL("../"+p,import.meta.url));
	const nested=await namedNestedInputs(blob),direct=await namedDirectProofInputs(blob);
	assert.notEqual(nested.sources.caller,direct.sources.caller);assert.equal(new Set([nested.sources.full,nested.sources.fin,nested.sources.resultOnly,direct.sources.typed]).size,4);
	for(const inputs of [namedNestedInputs,namedDirectProofInputs])
		await assert.rejects(inputs(p=>p.endsWith(".lean")?Buffer.from("a different theorem"):blob(p)));
});

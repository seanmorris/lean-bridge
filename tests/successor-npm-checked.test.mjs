/** @file The erasure witness must observe both callback directions, not just the ordinary application output. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkIntervalProof} from "./fixtures/candidate-npm-consumers/callback-proof.mjs";
import {checkedNamedSource,intervalKeys} from "../scripts/lib/successor-npm-checked-contract.mjs";
import {namedCallbackInputs} from "../scripts/lib/successor-npm-checked-clients.mjs";

test("a non-enumerable or symbol proof key is rejected in either returned or borrowed intervals",()=>{
	const exercise=(side,extra)=>{
		const add=(at,v)=>side===at?Object.defineProperty(v,extra,{value: true}):v;
		const callHost=f=>{
			const v=f(add("argument",{lo: 1n,hi: 3n}));if(v.lo>v.hi)throw Error("failed (5)");return v.hi-v.lo;
		};
		const api={withRecovery: f=>f,callHost,makeMixedClosure: ()=>Object.assign((_n,v)=>add("result",v),{dispose: ()=>true})};
		return checkIntervalProof(api);
	};
	assert.deepEqual(exercise(),intervalKeys);
	for(const side of ["argument","result"])for(const extra of ["ordered",Symbol("ordered")])
		assert.throws(()=>exercise(side,extra),/non-payload fields/u);
});
test("checked source selection binds the original module and an independent proof probe only for checked records",async()=>{
	const blob=p=>readFileSync(new URL("../"+p,import.meta.url));
	const scalar=await namedCallbackInputs("callback-subtype",blob),record=await namedCallbackInputs("callback-checked-record",blob);
	assert.equal(scalar.sources.original,scalar.sources.caller);assert.notEqual(record.sources.original,record.sources.caller);
	assert.ok(!Object.hasOwn(scalar.sources,"proofTypes"));assert.ok(Object.hasOwn(record.sources,"proofTypes"));
	assert.throws(()=>checkedNamedSource("callback-subtype",scalar.caller,record.caller));
	await assert.rejects(namedCallbackInputs("callback-checked-record",p=>p.endsWith(".lean")?Buffer.from("unrelated author"):blob(p)));
});

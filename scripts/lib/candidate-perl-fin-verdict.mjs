/** @file Require a mathematical bound rejection, no extra application callbacks, and successful recovery. */
import assert from "node:assert/strict";

const wide="184467440737095516170",expected=[
	["at-bound","5","5",["0","1","2"],"200"]
	, ["large-number","5",String(2n**200n),["0","1","2"],"200"]
	, ["empty-bound","0","0",["1"],"11"]
	, ["wide-bound",wide,wide,["1"],wide]
	, ["wide-above",wide,String(BigInt(wide)+1n),["1"],wide]
	, ["continuation","5","5",["1"],"101"]
];
const decimal=/^(?:0|[1-9][0-9]*)$/u;
const isBoundError=(e,bound)=>e==="Lean rejected a host callback result outside its Fin bound"
	||e==="host callback result is not below its Fin "+bound+" bound"
	||/^Lean Bridge callable graph failed \(status=10\): [^\n]+$/u.test(e);
/**
 * Report semantic failures separately from incomplete or mismatched test inputs.
 *
 * @param observations - Six actual invalid calls, each paired with a subsequent valid one.
 */
export function finReplyStatus(observations)
{
	assert.ok(Array.isArray(observations));assert.equal(observations.length,expected.length);const failures=[];
	for(const [i,[id,bound,input,calls,next]] of expected.entries())
	{
		const r=observations[i];assert.deepEqual([r.case,r.bound,r.input],[id,bound,input]);
		const outcome=Object.keys(r.observed);assert.ok(outcome.length===1&&["value","error"].includes(outcome[0]));
		for(const x of [r.calls,r.continued])assert.ok(Array.isArray(x)&&x.every(v=>typeof v==="string"&&decimal.test(v)));
		assert.equal(typeof r.nextValid,"string");assert.match(r.nextValid,decimal);
		const reasons=[];
		if(outcome[0]==="value")
		{
			assert.equal(typeof r.observed.value,"string");assert.match(r.observed.value,decimal);reasons.push("returned-value");
		}else
		{
			assert.ok(typeof r.observed.error==="string"&&r.observed.error.trim().length>0);
			if(!isBoundError(r.observed.error,bound))reasons.push("unattributed-exception");
		}
		if(JSON.stringify(r.calls)!==JSON.stringify(calls))reasons.push("unexpected-callback-count");
		if(r.continued.length)reasons.push("continuation-ran");
		if(r.nextValid!==next)reasons.push("failed-recovery");
		if(reasons.length)failures.push({case: id,reasons});
	}
	return {status: failures.length?"blocked":"passed",failures};
}

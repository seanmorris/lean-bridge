/** @file Check both public failure semantics and independent trace identity without accepting any extra cell. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {finReplyStatus} from "../../scripts/lib/candidate-perl-fin-verdict.mjs";
import {perlFinMatrix} from "../../scripts/lib/candidate-perl-fin-matrix.mjs";

const read=()=>JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/perl-option-fin-boundaries.json",import.meta.url)));
test("a Perl bound rejection stops the enclosing call and permits a later valid call",()=>{
	const observed=Object.values(read().samples)[0];assert.equal(finReplyStatus(observed).failures.length,6);
	const error="Lean rejected a host callback result outside its Fin bound";
	const good=observed.map(r=>{
		const calls=["at-bound","large-number"].includes(r.case)?["0","1","2"]:["1"];
		return {...r,observed: {error},calls,continued: []};
	});
	assert.deepEqual(finReplyStatus(good),{status: "passed",failures: []});
	const fail=(change,reason)=>{
		const copy=structuredClone(good);change(copy[0]);
		assert.deepEqual(finReplyStatus(copy).failures,[{case: "at-bound",reasons: [reason]}]);
	};
	fail(r=>{r.observed={value: "0"};},"returned-value");
	fail(r=>{r.observed.error="failed to load the Fin bounds library";},"unattributed-exception");
	fail(r=>{r.calls.push("3");},"unexpected-callback-count");
	fail(r=>{r.continued=["7"];},"continuation-ran");
	fail(r=>{r.nextValid="7";},"failed-recovery");
	const invalid=f=>{const v=structuredClone(good);f(v);assert.throws(()=>finReplyStatus(v));};
	invalid(r=>r.pop());invalid(r=>r.reverse());invalid(r=>{r[0].input="4";});
	invalid(r=>{r[0].observed={value: 0};});invalid(r=>{r[0].observed={error: ""};});
});
test("all 32 CPAN installs trace both packages and both author routes without granting callback-result credit",()=>{
	const r=read(),result=perlFinMatrix(r);assert.deepEqual([result.status,result.failures.length],["blocked",32]);
	const reject=f=>{const v=structuredClone(r);f(v);assert.throws(()=>perlFinMatrix(v));};
	reject(x=>x.runs.pop());reject(x=>{x.runs[1]=x.runs[0];});
	reject(x=>{x.runs[0].traces.runtime.archive=x.runs[0].archives.component;});
	reject(x=>{x.runs[0].caller=x.caller["boundary.pl"];});reject(x=>{x.runs[0].locations.pop();});
	reject(x=>{x.runs[0].mode="build-xs";});reject(x=>{x.runs[0].interpreter=x.runs[3].interpreter;});
	reject(x=>{x.producer.floor="2.36";x.author=sha256(canonicalJson(x.producer));});
	reject(x=>{Object.values(x.verdict)[0].status="passed";});
	reject(x=>{Object.values(x.samples)[0][5].continued=[];});
});

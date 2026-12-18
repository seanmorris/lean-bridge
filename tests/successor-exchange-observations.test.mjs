/** @file Frozen controls exercise cross-language comparisons; they must never be admitted as hosted evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {managedExchangeProducer} from "../scripts/lib/successor-managed-exchange.mjs";
import {portableExchangeProducer} from "../scripts/lib/successor-portable-exchange.mjs";
import {portableRepairObservation} from "../scripts/lib/successor-exchange-observations.mjs";
import {checkExchangeParity,exchangeReceiptPins,pinnedExchangeObservation,portableBaseDigest,portableBaseJob,portableBaseObservation,portableBaseRun,portableBaseSteps,successorExchangeObservation} from "../scripts/lib/successor-exchange-observations.mjs";

const read=name=>{
	const p="docs/evidence/candidate-226b7fe8/"+name+".json";
	try
	{return JSON.parse(readFileSync(new URL("../"+p,import.meta.url)));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+p]));}
};
const control=family=>{
	const r=read(family+"-exchange"),f=read(family+"-fields"),portable=family==="portable";
	assert.throws(()=>successorExchangeObservation(family,r));
	const verifier=portable?portableExchangeProducer:managedExchangeProducer;
	Object.assign(r,{scope: "successor-installed-"+family+"-exchange",candidate: successorNpmProduct,verifier});
	const parent=sha256(canonicalJson({scope: "same-job-"+family+"-exchange",candidate: r.candidate,verifier,comparison: r.comparisons.author,packed: r.packed,...portable?{vendor: r.vendor}:{}}));
	r.pins.fields=Object.values(f.pins)[0];
	const positions=new Set();
	for(const [group,report] of Object.entries(f.groups))
	{
		Object.assign(report,{candidate: r.candidate,verifier,original: parent});
		for(const [route,hosts] of Object.entries(r.callers[group].facts))for(const [h,facts] of Object.entries(hosts))
			for(const part of [...f.positions[h],...facts.positions])
			{
				const [shape,site]=part.split("/");positions.add([h,shape,route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));
			}
	}
	r.fields={parent,reports: f.groups,commonOutput: portable?f.groups.ruby.rows.reviewed.floors[0].runs[0]:f.groups.php.rows.ordinary.facts["php-native"].runs[0],positions: [...positions].sort(),sources: f.programs};
	return r;
};
test("only the exact hosted uploads and successor commits can contribute exchange observations",()=>{
	for(const [family,pin] of Object.entries(exchangeReceiptPins))
	{
		const path="docs/evidence/successor-c601940/"+family+"-exchange-hosted.json";
		let bytes;
		try
		{bytes=readFileSync(new URL("../"+path,import.meta.url));}
		catch(e)
		{if(e.code!=="ENOENT")throw e;bytes=execFileSync("git",["show","HEAD:"+path]);}
		assert.equal(sha256(bytes),pin.digest);const r=JSON.parse(bytes);
		const obs=pinnedExchangeObservation(family,r);assert.equal(obs.positions.length,family==="managed"?96:72);
		assert.throws(()=>pinnedExchangeObservation(family,{...r,job: pin.job+1}));
		assert.throws(()=>pinnedExchangeObservation(family,{...r,log: "0".repeat(64)}));
		assert.throws(()=>pinnedExchangeObservation(family,control(family)));
	}
});
test("the red portable job contributes only its three completed original exchange clients",()=>{
	const p="docs/evidence/successor-c601940/portable-exchange-base-hosted.json";
	let bytes;
	try
	{bytes=readFileSync(new URL("../"+p,import.meta.url));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;bytes=execFileSync("git",["show","HEAD:"+p]);}
	assert.equal(sha256(bytes),portableBaseDigest);const r=JSON.parse(bytes),ids=portableBaseObservation(r);
	assert.equal(ids.length,54);assert.ok(!ids.some(id=>/^\w+\/callback\/.+\/field$/u.test(id)));
	for(const mutate of [v=>{v.conclusion="success";},v=>{v.job++;},v=>{v.fields={};},v=>{delete v.callers.ruby;},v=>{v.callers.python.facts.reviewed.python.floors[0].ownership.pop();}])
	{const bad=structuredClone(r);mutate(bad);assert.throws(()=>portableBaseObservation(bad));}
	const names=["Require all portable exchange clients","Verify the fresh portable handoffs for the field callers","Install and relocate the three downstream field callers","Retain successor portable field reports"];
	const job={run_id: portableBaseRun,id: portableBaseJob,head_sha: portableExchangeProducer,status: "completed",conclusion: "failure",steps: names.map((name,i)=>({name,conclusion: ["success","failure","skipped","skipped"][i]}))};
	portableBaseSteps(job);job.steps[0].conclusion="failure";assert.throws(()=>portableBaseSteps(job));
});
test("the field-only repair adds six distinct positions per portable host and agrees with the managed callers",()=>{
	const get=name=>{
		const p="docs/evidence/successor-c601940/"+name+"-hosted.json";
		try
		{return JSON.parse(readFileSync(new URL("../"+p,import.meta.url)));}
		catch(e)
		{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+p]));}
	};
	const r=get("portable-fields"),base=get("portable-exchange-base"),managed=pinnedExchangeObservation("managed",get("managed-exchange"));
	const ids=portableRepairObservation(r,base,managed);
	for(const host of ["python","ruby","rust"])assert.equal(ids.filter(id=>id.startsWith(host+"/")).length,6);
	assert.ok(!portableBaseObservation(base).some(id=>ids.includes(id)));
	assert.throws(()=>portableRepairObservation({...r,added: r.positions},base,managed));
	assert.throws(()=>portableRepairObservation(r,{...base,job: r.hosted.job},managed));
	assert.throws(()=>portableRepairObservation(r,base,{...managed,output: ""}),/Cross-language exchange mismatch/u);
});
test("seven installed exchange callers must agree on the same Lean contract and results independently of their target archives",()=>{
	const managed=control("managed"),portable=control("portable");
	const m=successorExchangeObservation("managed",managed),p=successorExchangeObservation("portable",portable);
	assert.notEqual(managed.packed.ordinary.component,portable.packed.ordinary.component);
	assert.equal(m.positions.length,96);assert.equal(p.positions.length,72);checkExchangeParity(m,p);
	for(const key of ["output","source","contract"])
		assert.throws(()=>checkExchangeParity(m,{...p,[key]: "different"}),/Cross-language exchange mismatch/u);
	assert.throws(()=>checkExchangeParity(p,m));
	for(const [family,receipt,mutate] of [
		["managed",managed,r=>{r.callers.jvm.facts.reviewed.kotlin.observations.closed=1;}]
		, ["managed",managed,r=>{r.callers.php.facts.ordinary["php-native"].observations.values.replies.reverse();}]
		, ["managed",managed,r=>{r.fields.positions.push("java/fin/ordinary-source/result");}]
		, ["managed",managed,r=>{r.pins.fields=r.pins.jvm;}]
		, ["portable",portable,r=>{r.callers.rust.facts.ordinary.rust.floors[0].rustTicket.second="recovered=0";}]
		, ["portable",portable,r=>{r.callers.python.facts.reviewed.python.floors[1].ticketOwnership.pop();}]
		, ["portable",portable,r=>{r.inputs["tests/fixtures/structured-types/tariff-ticket-application.rb"]="0".repeat(64);}]
		, ["portable",portable,r=>{r.fields.reports.ruby.rows.ordinary.floors[0].runs.pop();}]
	]){
		const changed=structuredClone(receipt);mutate(changed);assert.throws(()=>successorExchangeObservation(family,changed));
	}
});

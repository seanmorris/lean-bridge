/** @file Check borrowed versus leased placement, cleanup, caller identity and three-engine coverage. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkTariffReport,tariffContract,tariffFiles} from "../../scripts/lib/candidate-tariff.mjs";
import {leasedClosureFieldReviewedIr} from "./owned-aggregate-fixture.mjs";
import {checkTariffEngines} from "../../scripts/lib/candidate-tariff-replay.mjs";
import {addFiveIdentityCells} from "../../scripts/lib/candidate-five-identity-cells.mjs";
import {applicationContract,applicationFiles,checkApplicationReport} from "../../scripts/lib/candidate-application-callback.mjs";

const fixture=()=>leasedClosureFieldReviewedIr({staged: true});
const blob=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
const sources=Object.fromEntries(Object.entries(tariffFiles).map(([name,path])=>[name,sha256(blob("tests/fixtures/"+path))]));

test("an application registration forwarded by Lean is not a Lean-created closure",()=>{
	const project=()=>leasedClosureFieldReviewedIr({staged: true,hostFunctions: true}),facts=applicationContract(project());
	assert.deepEqual(facts.placements,["callback/result","callback/callback-parameter","callback/callback-result"]);
	assert.throws(()=>applicationContract(fixture()));
	for(const edit of [
		x=>{x.declarations.find(d=>d.id===facts.pass).result.ownership="borrow";}
		, x=>{x.types.find(t=>t.id===facts.visitor).callable.parameters[0].lifetime.scope="explicit";}
		, x=>{x.types.find(t=>t.id===facts.chooser).callable.result.type={kind: "primitive",name: "uint32"};}
	]){
		const bad=project();edit(bad);assert.throws(()=>applicationContract(bad));
	}
	const files=Object.fromEntries(Object.entries(applicationFiles).map(([k,p])=>[k,sha256(blob("tests/fixtures/"+p))]));
	for(const r of ["ordinary","reviewed"])
	{
		const original=JSON.parse(blob("docs/evidence/npm-application-functions-20261126/"+r+".json"));
		checkApplicationReport(original,files);
		for(const edit of [x=>{x.node.calls=2;},x=>{x.typescript.typedValue=100;},x=>{x.browser.react=x.browser.page;},x=>{x.browser.worker.staleCalls=1;},x=>{x.browser.worker.errorPreserved=false;}])
		{const bad=structuredClone(original);edit(bad);assert.throws(()=>checkApplicationReport(bad,files));}
	}
});

test("the authentic Tariff replay cannot qualify the Ticket job, a missing engine or a different function placement",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
	const l=JSON.parse(read("ledger")),original=JSON.parse(read("npm-tariff")),exact=new Map();
	assert.equal(addFiveIdentityCells(exact,l,read,"npm-tariff"),40);
	assert.throws(()=>addFiveIdentityCells(exact,l,read,"npm-tariff"));assert.equal(exact.size,40);
	assert.throws(()=>addFiveIdentityCells(new Map(),{...l,npmTicket: l.npmTariff},()=>read("npm-tariff"),"npm-ticket"));
	assert.equal(addFiveIdentityCells(new Map(),{...l,npmApplicationCallbacks: null},()=>assert.fail("unpinned suite"),"npm-application-callbacks"),0);
	assert.throws(()=>addFiveIdentityCells(new Map(),{...l,npmApplicationCallbacks: l.npmTariff},()=>read("npm-tariff"),"npm-application-callbacks"));
	const mutations=[
		r=>{r.hosted.job=147636778355;}
		, r=>{r.rows[0].contract.placements[0]="closure/callback-parameter";}
		, r=>{r.rows[1].runtime=r.rows[1].component;}
		, r=>{r.rows[1].replay.relocated=false;}
		, r=>{r.rows[0].replay.typed.applicationField.recovered=0;}
		, r=>{delete r.rows[0].engines.firefox;r.rows[0].browsers=sha256(canonicalJson(r.rows[0].engines));}
	];
	for(const edit of mutations)
	{
		const r=structuredClone(original);edit(r);const b=Buffer.from(canonicalJson(r)),map=new Map();
		assert.throws(()=>addFiveIdentityCells(map,{...l,npmTariff: {...l.npmTariff,sha256: sha256(b)}},()=>b,"npm-tariff"));
		assert.equal(map.size,0);
	}
});

test("application callback credit requires a working host registration on every route",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const l=JSON.parse(read("ledger")),name="npm-application-callbacks",m=new Map();assert.equal(addFiveIdentityCells(m,l,read,name),30);
	assert.throws(()=>addFiveIdentityCells(m,l,read,name));assert.equal(m.size,30);
	const mutations=[
		r=>{r.rows[1].replay.node.staleCalls=1;}
		, r=>{r.rows[0].replay.typed.errorPreserved=false;}
		, r=>{r.rows[1].replay.relocated=false;}
		, r=>{
			delete r.rows[0].engines.webkit;r.rows[0].browsers=sha256(canonicalJson(r.rows[0].engines));
		}
	];
	for(const edit of mutations)
	{
		const r=JSON.parse(read(name));edit(r);const b=canonicalJson(r),map=new Map(),pin={...l.npmApplicationCallbacks,sha256: sha256(b)};
		assert.throws(()=>addFiveIdentityCells(map,{...l,npmApplicationCallbacks: pin},()=>b,name));assert.equal(map.size,0);
	}
});

test("only four witnessed identity positions, not all directions of a function or a declared Ticket",()=>{
	const ir=fixture(),facts=tariffContract(ir);
	assert.deepEqual(facts.placements,["callback/field","closure/field","closure/parameter","closure/callback-result"]);
	for(const change of [
		x=>{x.types.find(t=>t.id===facts.record).fields[0].type={kind: "primitive",name: "uint32"};}
		, x=>{x.declarations.find(d=>d.name==="packQuote").parameters[0].lifetime.scope="explicit";}
		, x=>{x.types.find(t=>t.id===facts.chooser).callable.result.ownership="borrow";}
		, x=>{x.types.find(t=>t.id===facts.chooser).callable.result.type={kind: "primitive",name: "uint32"};}
		, x=>{x.aggregatePolicy.closureFields=[];}
	]){const changed=fixture();change(changed);assert.throws(()=>tariffContract(changed));}
});

test("historical executions validate the report checker but grant no candidate credit",()=>{
	for(const route of ["ordinary","reviewed"])
	{
		const report=JSON.parse(blob("docs/evidence/npm-host-field-calls-20261126/"+route+".json"));checkTariffReport(report,sources);
		for(const change of [
			x=>{delete x.browser.worker;}
			, x=>{x.browser.react.keptValue=x.browser.page.keptValue;}
			, x=>{x.typescript.entries=1;}
			, x=>{x.browser.worker.applicationField.recovered=0;}
			, x=>{x.node.after=1;}
			, x=>{x.typescript.held=0;}
			, x=>{x.sourceHashes["calls.mjs"]=x.sourceHashes["worker.mjs"];}
		]){const copy=structuredClone(report);change(copy);assert.throws(()=>checkTariffReport(copy,sources));}
	}
});

test("checking three browser contexts does not substitute for checking three engines",()=>{
	const observations=JSON.parse(blob("docs/evidence/npm-host-field-calls-20261126/ordinary.json")).browser;
	// Synthetic engine envelopes for negative controls only, never released as evidence.
	const rows=Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,{version: "1.0",observations: structuredClone(observations)}]));
	checkTariffEngines(rows);
	for(const mutate of [x=>{delete x.webkit;},x=>{x.firefox.version="unknown";},x=>{delete x.webkit.observations.react;},x=>{x.chromium.observations.worker.after=1;}])
	{const copy=structuredClone(rows);mutate(copy);assert.throws(()=>checkTariffEngines(copy));}
});

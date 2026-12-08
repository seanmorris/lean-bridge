/** @file Check borrowed versus leased placement, cleanup, caller identity and three-engine coverage. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkTariffReport,tariffContract,tariffFiles} from "../../scripts/lib/candidate-tariff.mjs";
import {leasedClosureFieldReviewedIr} from "./owned-aggregate-fixture.mjs";

const fixture=()=>leasedClosureFieldReviewedIr({staged: true});
const blob=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
const sources=Object.fromEntries(Object.entries(tariffFiles).map(([name,path])=>[name,sha256(blob("tests/fixtures/"+path))]));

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

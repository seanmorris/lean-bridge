/** @file Verify candidate Ticket and incoming function testers against the retained original public callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkTicketReport,ticketContract,ticketFiles,ticketSuites} from "../../scripts/lib/candidate-ticket.mjs";
import {ownedDotnetCallbacksReviewedIr} from "./owned-dotnet-callback-fixture.mjs";

const blob=path=>execFileSync("git",["show",corpusCandidate+":"+path]);
test("Ticket and incoming function positions require the correct ownership, direction and underlying type",()=>{
	const fixture=()=>ownedDotnetCallbacksReviewedIr(),c=ticketContract(fixture());
	assert.deepEqual(c.placements,["resource/parameter","resource/result","resource/callback-parameter","resource/callback-result","closure/callback-parameter"]);
	for(const mutate of [
		ir=>{ir.types.find(t=>t.id===c.ticket).kind="record";}
		, ir=>{ir.types.find(t=>t.id===c.construct).callable.parameters[0].ownership="lease";}
		, ir=>{ir.types.find(t=>t.id===c.factory).callable.result.type.id="lean:Owned.Bundle";}
		, ir=>{ir.types.find(t=>t.id===c.incoming).callable.parameters[0].type.id=c.ticket;}
		, ir=>{ir.declarations.find(t=>t.name==="serial").parameters[0].lifetime.scope="explicit";}
		, ir=>{ir.declarations.find(t=>t.name==="newTicket").result.ownership="borrow";}
	]){const bad=fixture();mutate(bad);assert.throws(()=>ticketContract(bad));}
});
for(const suite of ticketSuites) test("historical "+suite+" clients corroborate both routes; not a candidate release",()=>{
	const dir=suite==="ticket"?"npm-ticket-callbacks-20261126":"npm-incoming-functions-20261126/matched";
	const sources=Object.fromEntries(Object.entries(ticketFiles(suite)).map(([k,v])=>[k,sha256(blob("tests/fixtures/"+v))]));
	for(const route of ["ordinary","reviewed"])
	{
		const orig=JSON.parse(blob("docs/evidence/"+dir+"/"+route+".json"));
		checkTicketReport(suite,orig,sources);
		const edits=[r=>{delete r.browser.worker;},r=>{r.browser.react=r.browser.page;},r=>{r.node.after=1;},r=>{r.sourceHashes["typed.mts"]=r.sourceHashes["calls.mjs"];}];
		if(suite==="ticket") edits.push(r=>{r.typescript.reply=800;},r=>{r.browser.worker.failed=false;});
		else edits.push(r=>{r.typescript.typedEntries=0;},r=>{r.browser.page.active=0;},r=>{r.browser.worker.expired=1;});
		for(const mutate of edits)
		{const bad=structuredClone(orig);mutate(bad);assert.throws(()=>checkTicketReport(suite,bad,sources));}
	}
});

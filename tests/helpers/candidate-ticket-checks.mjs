/** @file Verify candidate Ticket and incoming function testers against the retained original public callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addFiveIdentityCells} from "../../scripts/lib/candidate-five-identity-cells.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkTicketReport,ticketContract,ticketFiles,ticketSuites} from "../../scripts/lib/candidate-ticket.mjs";
import {ownedDotnetCallbacksReviewedIr} from "./owned-dotnet-callback-fixture.mjs";
import {ticketFieldContract,ticketFieldResult,checkTicketFieldBrowser} from "../../scripts/lib/candidate-ticket-field.mjs";

test("a resource field requires the nominal Ticket on both sides of the echo and valid independent browser observations",()=>{
	const ir=ownedDotnetCallbacksReviewedIr(),c=ticketFieldContract(ir);assert.deepEqual(c,{record: "lean:Owned.Bundle",field: "primary",resource: "lean:Owned.Ticket",echo: "lean:Owned.echoRecord"});
	for(const mutate of [d=>{d.types.find(t=>t.id===c.record).fields[0].type={kind: "primitive",name: "nat"};},d=>{d.types.find(t=>t.id===c.resource).host={targets: ["javascript"]};},d=>{d.declarations.find(v=>v.id===c.echo).result.ownership="copy";}])
	{const bad=structuredClone(ir);mutate(bad);assert.throws(()=>ticketFieldContract(bad));}
	const obs={page: ticketFieldResult(false),react: ticketFieldResult(true),worker: ticketFieldResult(true)};checkTicketFieldBrowser(obs);
	for(const mutate of [o=>{o.react=o.page;},o=>{o.worker.rejected.pop();},o=>{o.page.recovery="0";},o=>{o.page.after=1;}])
	{const bad=structuredClone(obs);mutate(bad);assert.throws(()=>checkTicketFieldBrowser(bad));}
});

const blob=path=>execFileSync("git",["show",corpusCandidate+":"+path]);
test("only the pinned Ticket packages qualify both routes and all five host profiles",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
	const ledger=JSON.parse(read("ledger")),original=JSON.parse(read("npm-ticket")),map=new Map();
	assert.equal(addFiveIdentityCells(map,{...ledger,npmTicket: null},()=>assert.fail("unpinned receipt was read"),"npm-ticket"),0);
	assert.equal(addFiveIdentityCells(map,ledger,read,"npm-ticket"),50);
	assert.throws(()=>addFiveIdentityCells(map,ledger,read,"npm-ticket"));assert.equal(map.size,50);
	assert.ok(![...map.keys()].some(k=>k.endsWith("/field")));
	for(const change of [
		r=>{r.hosted.job--;}
		, r=>{r.pair.reviewedReceiptSha256=r.pair.ordinaryReceiptSha256;}
		, r=>{r.rows[0].contract.placements[0]="resource/field";}
		, r=>{r.rows[1].consumers.incoming.replay.relocated=false;}
		, r=>{r.rows[0].consumers.ticket.replay.typed.reply=800;}
		, r=>{const x=r.rows[1].consumers.incoming;delete x.engines.webkit;x.browsers=sha256(canonicalJson(x.engines));}
		, r=>{const x=r.rows[0].consumers.ticket;x.engines.firefox.observations.worker.failed=false;x.browsers=sha256(canonicalJson(x.engines));}
	]){
		const r=structuredClone(original),out=new Map();change(r);const b=Buffer.from(canonicalJson(r));
		assert.throws(()=>addFiveIdentityCells(out,{...ledger,npmTicket: {...ledger.npmTicket,sha256: sha256(b)}},()=>b,"npm-ticket"));
		assert.equal(out.size,0);
	}
});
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

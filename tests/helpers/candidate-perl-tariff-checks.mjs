/** Distinct source and runtime controls for borrowed Perl functions, owned closures, and Ticket exchanges. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {leasedClosureFieldReviewedIr} from "./owned-aggregate-fixture.mjs";
import {checkPerlEvidenceModule} from "../../scripts/lib/candidate-perl-proof.mjs";
import {perlTariffClients,perlTariffSites,checkTariffRuntime,tariffOptions} from "../../scripts/lib/candidate-perl-tariff.mjs";
const get=p=>readFileSync(new URL("../../"+p,import.meta.url));
test("Tariff requires actual Perl applications and distinct callback, closure and Ticket sites",()=>{
	assert.equal(Object.keys(perlTariffClients(get)).length,5);assert.throws(()=>perlTariffClients(p=>p.endsWith("tariff-incoming.pl")?Buffer.from("1;"):get(p)));
	const make=opts=>leasedClosureFieldReviewedIr({staged:true,...opts}),ir=make(tariffOptions);
	const sites=perlTariffSites(ir);assert.equal(sites.ticket,"lean:Owned.Ticket");assert.equal(sites.incoming.closure,sites.application.function);
	for(const k of ["hostFunctions","incoming","ticketExchange"])assert.throws(()=>perlTariffSites(make({...tariffOptions,[k]:false})));
	for(const mutate of [r=>{r.types.find(t=>t.id===sites.incoming.visitor).callable.parameters[0].ownership="lease";},
		r=>{r.declarations.find(d=>d.id==="lean:Owned.passApplicationQuote").result.lifetime.scope="call";},
		r=>{r.declarations.find(d=>d.id==="lean:Owned.ticketSerial").parameters[0].type={kind:"primitive",name:"uint32"};}]){
		const bad=structuredClone(ir);mutate(bad);assert.throws(()=>perlTariffSites(bad));
	}
	checkPerlEvidenceModule("LeanBridge::TariffQuotes");assert.throws(()=>checkPerlEvidenceModule("LeanBridge::Runtime"));
});
test("reject skipped lifetime observations, changed runtime identities, or missing second Ticket",()=>{
	const labels=s=>s.split(" ").map(k=>[k,k==="held"?2:k==="afterShutdown"?0:1]),identity={version:"5.36.3",archname:"t",useithreads:"define"};
	const x={fields:{version:identity.version,arch:"t",threads:"threaded",installReceiptSha256:"1".repeat(64),baseline:1,after:1,held:2,shutdown:0,stageCalls:1,staged:44,staleVisits:0,recovered:42},
		host:{baseline:1,settled:Array(6).fill(1),held:2,afterShutdown:0,hostCalls:3,reentries:1},
		incoming:labels("baseline success error held lease errorLease nested fresh afterShutdown"),
		application:labels("baseline expired held forward nested ticket42 ticket71 fresh afterShutdown")};
	checkTariffRuntime(x,identity);
	for(const alter of [v=>v.application.splice(6,1),v=>v.incoming[4][1]++,v=>v.host.settled.pop(),v=>v.fields.staleVisits++,v=>v.fields.threads="unthreaded"]){
		const v=structuredClone(x);alter(v);assert.throws(()=>checkTariffRuntime(v,identity));
	}
});

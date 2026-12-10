/** @file Check the public CPAN immediate-cursor contract without awarding installed credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkDialsTicket,dialsSites,perlDialsReviewSha} from "../scripts/lib/candidate-dials.mjs";
import {checkPerlCursorObservation} from "../scripts/lib/candidate-perl-immediate.mjs";

test("the CPAN cursor interface includes a synchronous leased item and typed step error",()=>{
	const bytes=readFileSync(new URL("./fixtures/candidate-perl-immediate/Dials.binding-ir.json",import.meta.url)),ir=JSON.parse(bytes);
	assert.equal(canonicalJson(ir),bytes.toString());assert.equal(sha256(bytes),perlDialsReviewSha);
	assert.match(checkDialsTicket(ir),/^[0-9a-f]{64}$/u);assert.equal(dialsSites(ir,"cpan").length,4);
	const method=v=>v.declarations.find(d=>d.source.declaration==="TicketPulls.tickets");
	const changes=[
		v=>{method(v).result.ownership="borrow";}
		, v=>method(v).effects.push("async")
		, v=>{v.errors.find(e=>e.id==="error:Step.TicketPulls.tickets").payload={kind: "primitive",name: "u32"};}
		, v=>{method(v).source.extensions["lean-bridge.dev/pull-protocol"].next="Dials.next";}
	];
	for(const change of changes)
	{
		const bad=structuredClone(ir);change(bad);assert.throws(()=>dialsSites(bad,"cpan"));
	}
});
test("Perl distinguishes undef, EOF, error stages, ownership, recovery and installed module origins",()=>{
	const arch="x86_64-linux",files={},loaded={};
	for(const n of ["Runtime","Dials"])for(const p of ["LeanBridge/"+n+".pm","auto/LeanBridge/"+n+"/"+n+".so"])
	{
		loaded[p]=sha256(p);files["lib/perl5/"+arch+"/"+p]={sha256: loaded[p]};
	}
	const r={
		counts: [0,10000,10101,10101]
		, empty: []
		, units: [[null],[null],[],[]]
		, first: [0]
		, factory: ["LeanBridge::Dials::Error::checked","Dials.checked","factory"]
		, step: ["LeanBridge::Dials::StepError::checked","Dials.checkedNext","step"]
		, after_step: []
		, before_io: [null]
		, io: ["LeanBridge::Dials::IOError","Dials.nextUnit","unit step"]
		, ticket: ["LeanBridge::Dials::StepError::tickets","TicketPulls.nextTicket",1,1,83,1]
		, recovered: [0,1]
		, state: "closed"
		, async_loaded: 0
		, loaded
	};
	assert.deepEqual(checkPerlCursorObservation(r,arch,files).units,[[null],[null],[],[]]);
	const changes=[
		v=>{v.units[1]=[];}
		, v=>{v.after_step=[null];}
		, v=>{v.step=v.factory;}
		, v=>{v.ticket[3]=0;}
		, v=>{v.ticket[5]=2;}
		, v=>{v.recovered=[];}
		, v=>{v.async_loaded=1;}
		, v=>{v.loaded["auto/LeanBridge/Dials/Dials.so"]=v.loaded["LeanBridge/Dials.pm"];}
	];
	for(const change of changes)
	{
		const bad=structuredClone(r);change(bad);assert.throws(()=>checkPerlCursorObservation(bad,arch,files));
	}
	assert.throws(()=>checkPerlCursorObservation(r,"x86_64-linux-thread-multi",files));
});

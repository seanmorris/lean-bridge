/** @file Bind managed Ticket exchange evidence to distinct resources and real host callbacks. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {exchangeHosts,exchangePlacements,exchangePrograms,exchangeValues,managedExchangeContract} from "../../scripts/lib/candidate-exchange-placements.mjs";
import {leasedClosureFieldReviewedIr} from "./owned-aggregate-fixture.mjs";

const ir=()=>leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true});
const program=h=>readFileSync(new URL("../fixtures/"+exchangePrograms[h],import.meta.url),"utf8");
test("the manufactured Ticket, callback reply and serial result are three distinct positions",()=>{
	assert.equal(managedExchangeContract(ir()).make,"lean:Owned.newTicket");
	for(const change of [
		(r,d,cb)=>{cb.callable.parameters[0].ownership="copy";}
		, (r,d,cb)=>{cb.callable.result.type={kind: "primitive",name: "uint32"};}
		, (r,d,cb)=>{cb.callable.result.lifetime.scope="call";}
		, (r,d)=>{d.result.type=d.parameters[0].type;}
		, r=>{r.declarations.find(d=>d.name==="newTicket").result.ownership="borrow";}
	]) {
		const r=ir(),d=r.declarations.find(d=>d.name==="exchangeTicket"),cb=r.types.find(t=>t.id===d.parameters[1].type.id);
		change(r,d,cb);assert.throws(()=>managedExchangeContract(r));
	}
});
test("each language must deliver its own public Ticket program, not merely the shared archive",()=>{
	for(const h of exchangeHosts)
	{
		const src=program(h),p=exchangePlacements(h,src);assert.equal(p.length,h==="dotnet"?9:7);assert.ok(!p.includes("resource/field"));
		const serial=h==="dotnet"?"TicketSerial":h==="php-native"?"ticket_serial":"ticketSerial";
		assert.throws(()=>exchangePlacements(h,src.replaceAll(serial,"omitted")));
		assert.throws(()=>exchangePlacements(h,program(h==="java"?"kotlin":"java")));
	}
});
test("JVM exchange receipts require distinct replies, callback recovery and release of borrowed registrations",()=>{
	const obs={baseline: 1,expired: 1,held: 2,forward: 1,nested: 1,ticket42to43: 1,ticket71to72: 1,afterThreadExit: 0,values: {forwarded: 42,afterFailure: 43,calls: 3,firstTicket: 43,secondTicket: 72}};
	assert.equal(exchangeValues("java",obs).closed,0);
	for(const change of [
		v=>{v.values.secondTicket=800;}
		, v=>{v.values.firstTicket=42;}
		, v=>{v.afterThreadExit=1;}
		, v=>{v.held=v.baseline;}
		, v=>{delete v.nested;}
		, v=>{v.values.afterFailure=42;}
	]) {
		const copy=structuredClone(obs);change(copy);assert.throws(()=>exchangeValues("kotlin",copy));
	}
});

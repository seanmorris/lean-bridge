/** @file Tie each Perl identity claim to an actual frozen caller and to the ownership sites in its release. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {applicationContract} from "./candidate-application-callback.mjs";
import {verifyDirectQuoteCounts} from "../../tests/helpers/direct-quote-counts.mjs";
import {checkTicketExchangePositions} from "../../tests/helpers/staged-quote-project.mjs";

export const tariffOptions={incoming: true,hostFunctions: true,ticketExchange: true};
export const perlTariffModule="LeanBridge::TariffQuotes";
export const perlTariffClientPins={
	"tariff-fields.pl": "590c3d40923a79ebc9e64a89c8084ed8826f7c2f679f43a3e89312f2aaebcbad"
	, "tariff-host-fields.pl": "cd19b3b06a412a0d79d3044a320a3a09682635c32ac197cceb5a916f9e50b7fc"
	, "tariff-incoming.pl": "aa95ebef1d5332a68f6f7cb3b96c4c65c2821fa368e03a28290be229b4ffed0f"
	, "tariff-incoming-observer.pl": "c401c9bab981353379f87d7ba8ff93d5f83ea274d68961a4f42c4a0e44c674b3"
	, "tariff-application.pl": "ccd34a6dc536c0fdf893af6e93d4627fcb9d7350aa46d7d39dffcf156eed9ca4"};
/**
 * Read the original Perl Tariff applications.
 *
 * @param get - Read the named input from the candidate.
 */
export function perlTariffClients(get)
{
	return Object.fromEntries(Object.entries(perlTariffClientPins).map(([name,sha])=>{
		const b=get("tests/fixtures/structured-types/"+name);assert.equal(sha256(b),sha,name);return [name,b];
	}));
}
/**
 * Check public Tariff sites in the binding declarations.
 *
 * @param ir - Public binding IR for this author route.
 */
export function perlTariffSites(ir)
{
	const application=applicationContract(ir);checkTicketExchangePositions(ir);
	const one=(xs)=>{assert.equal(xs.length,1);return xs[0];},decl=n=>one(ir.declarations.filter(d=>d.id==="lean:Owned."+n && d.source.declaration==="Owned."+n));
	const input=decl("visitQuote").parameters[1].type.id,visitor=one(ir.types.filter(t=>t.id===input));
	const borrow=visitor.callable.parameters[0],produced=decl("unpackQuote").result;
	assert.deepEqual([borrow.type,borrow.ownership,borrow.lifetime.scope],[produced.type,"borrow","call"]);
	assert.deepEqual([produced.ownership,produced.lifetime.scope],["lease","explicit"]);
	return {application,incoming: {visitor: input,closure: borrow.type.id},ticket: decl("newTicket").result.type.id};
}
/**
 * Match the runtime evidence to the selected Perl interpreter.
 *
 * @param x - Observed downstream execution record.
 * @param interpreter - Perl interpreter for this run.
 */
export function checkTariffRuntime(x,interpreter)
{
	const {fields: f,host: h,incoming: i,application: a}=x;
	assert.deepEqual(Object.keys(x).sort(),["application","fields","host","incoming"]);
	assert.deepEqual([f.version,f.arch,f.threads],[interpreter.version,interpreter.archname,interpreter.useithreads==="define"?"threaded":"unthreaded"]);
	assert.match(f.installReceiptSha256,/^[a-f0-9]{64}$/u);
	assert.deepEqual([f.baseline,f.after,f.shutdown,f.stageCalls,f.staged,f.staleVisits,f.recovered],[1,1,0,1,44,0,42]);assert.ok(Number.isSafeInteger(f.held)&&f.held>1);
	assert.deepEqual([h.baseline,h.settled,h.afterShutdown,h.hostCalls,h.reentries],[1,[1,1,1,1,1,1],0,3,1]);assert.ok(Number.isSafeInteger(h.held)&&h.held>1);
	assert.deepEqual(i.map(([label])=>label),["baseline","success","error","held","lease","errorLease","nested","fresh","afterShutdown"]);
	verifyDirectQuoteCounts(Object.fromEntries(i),{closed: "afterShutdown"});
	assert.deepEqual(a.map(([label])=>label),["baseline","expired","held","forward","nested","ticket42","ticket71","fresh","afterShutdown"]);
	for(const [label,value] of a)assert.ok(label==="held"?Number.isSafeInteger(value)&&value>1:value===(label==="afterShutdown"?0:1),label);
}
/**
 * Hash the canonical Tariff evidence.
 *
 * @param value - Value to encode and hash.
 */
export const tariffHash=value=>sha256(canonicalJson(value));

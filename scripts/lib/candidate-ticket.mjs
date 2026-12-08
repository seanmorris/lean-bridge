/** @file Identify the resource and incoming-function boundaries exercised by the original npm clients. */
import assert from "node:assert/strict";

export const ticketSuites=["ticket","incoming"];
export const ticketPlacements=["resource/parameter","resource/result","resource/callback-parameter","resource/callback-result","closure/callback-parameter"];
const one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Select the original consumer and its browser entry points.
 *
 * @param suite - Installed client whose exact files must be retained.
 */
export function ticketFiles(suite)
{
	assert.ok(ticketSuites.includes(suite));const base=suite==="ticket"?"npm-ticket-callbacks/":"npm-incoming-function/";
	return {"calls.mjs": base+"calls.mjs","calls.d.mts": base+"calls.d.mts","typed.mts": base+"typed.mts","observer.mjs": "structured-types/tariff-observer.mjs","page.mjs": "javascript-host-record/page.mjs","worker.mjs": "javascript-host-record/worker.mjs"};
}

/**
 * Verify the specific resource and function signatures at the public boundary.
 *
 * @param ir - Actual installed component interface.
 */
export function ticketContract(ir)
{
	const named=id=>({kind: "named",id}),ticket=named("lean:Owned.Ticket"),bundle=named("lean:Owned.Bundle"),nat={kind: "primitive",name: "nat"};
	const type=ref=>{assert.equal(ref.kind,"named");return one(ir.types.filter(t=>t.id===ref.id));};
	const decl=name=>one(ir.declarations.filter(d=>d.source.declaration==="Owned."+name && d.id==="lean:Owned."+name));
	const call=arg=>{const t=type(arg.type);assert.deepEqual([t.kind,t.representation],["callback","identity"]);return t.callable;};
	const site=(s,t,own,scope)=>assert.deepEqual([s.type,s.ownership,s.lifetime?.scope],[t,own,scope]);
	assert.deepEqual([type(ticket).kind,type(ticket).representation],["resource","identity"]);
	const make=decl("newTicket"),read=decl("serial"),construct=decl("construct"),factory=decl("factory"),receive=decl("withFunction");
	assert.deepEqual(make.parameters.map(p=>p.type),[nat,{kind: "primitive",name: "string"}]);site(make.result,ticket,"lease","explicit");
	site(one(read.parameters),ticket,"borrow","call");assert.deepEqual(read.result.type,nat);
	site(construct.parameters[0],ticket,"borrow","call");site(construct.result,bundle,"lease","explicit");
	const visit=construct.parameters[1];site(visit,visit.type,"borrow","call");site(one(call(visit).parameters),ticket,"borrow","call");
	site(call(visit).result,bundle,"lease","explicit");
	const give=one(factory.parameters);site(give,give.type,"borrow","call");site(call(give).result,ticket,"lease","explicit");site(factory.result,ticket,"lease","explicit");
	const cb=receive.parameters[1];site(cb,cb.type,"borrow","call");const [fn,row]=call(cb).parameters;
	site(fn,fn.type,"borrow","call");site(row,bundle,"borrow","call");assert.deepEqual(one(call(fn).parameters).type,bundle);assert.deepEqual(call(fn).result.type,bundle);
	return {ticket: ticket.id,construct: visit.type.id,factory: give.type.id,incoming: fn.type.id,placements: [...ticketPlacements]};
}

/**
 * Check the result for the input selected by this host.
 *
 * @param suite - Selected client.
 * @param host - Actual execution context.
 * @param observed - Its unchanged return value.
 */
export function checkTicketCall(suite,host,observed)
{
	assert.ok(ticketSuites.includes(suite));assert.ok(["node","typescript","page","react","worker"].includes(host));
	const n=["react","worker"].includes(host)?71:42;
	if(suite==="ticket") assert.deepEqual(observed,{argument: n,reply: n+1,seen: 1,replies: 1,failed: true,after: 0});
	else
	{
		const {active,...rest}=observed;assert.ok(Number.isSafeInteger(active) && active>0);
		assert.deepEqual(rest,{value: n,visits: 2,expired: 2,recovered: true,baseline: 0,after: 0,...host==="typescript"?{typedEntries: 2}:{}});
	}
}

/**
 * Require independent page, React and dedicated-worker outcomes.
 *
 * @param suite - Selected client.
 * @param results - Original browser observations.
 */
export function checkTicketBrowser(suite,results)
{
	assert.deepEqual(Object.keys(results).sort(),["page","react","worker"]);
	for(const [host,v] of Object.entries(results)) checkTicketCall(suite,host,v);
}

/**
 * Reconcile all five installed callers with the unchanged candidate source files.
 *
 * @param suite - Selected client.
 * @param row - Original execution report.
 * @param sources - Digests from the immutable candidate tree.
 */
export function checkTicketReport(suite,row,sources)
{
	assert.deepEqual(Object.keys(sources).sort(),Object.keys(ticketFiles(suite)).sort());
	assert.deepEqual(row.sourceHashes,sources);for(const digest of Object.values(sources)) assert.match(digest,/^[0-9a-f]{64}$/u);
	checkTicketCall(suite,"node",row.node);checkTicketCall(suite,"typescript",row.typescript);checkTicketBrowser(suite,row.browser);
}

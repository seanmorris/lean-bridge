/** @file Distinguish a Ticket inside the Bundle record from a direct argument, callback or plain copied value. */
import assert from "node:assert/strict";

const one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Read the actual public record and the resource identity that the installed echo operation borrows and returns.
 *
 * @param ir - Binding from the authenticated component, not an installed-run summary.
 */
export function ticketFieldContract(ir)
{
	const get=n=>one(ir.types.filter(t=>t.id==="lean:Owned."+n)),row=get("Bundle"),ticket=get("Ticket"),field=one(row.fields.filter(f=>f.name==="primary"));
	assert.deepEqual([row.kind,row.representation,ticket.kind,ticket.representation,ticket.host],["record","owned","resource","identity",null]);
	assert.deepEqual(field.type,{kind: "named",id: ticket.id});const fn=one(ir.declarations.filter(d=>d.source.declaration==="Owned.echoRecord")),arg=one(fn.parameters);
	for(const s of [arg,fn.result])assert.deepEqual(s.type,{kind: "named",id: row.id});assert.deepEqual([arg.ownership,arg.lifetime.scope,fn.result.ownership,fn.result.lifetime.scope],["borrow","call","lease","explicit"]);
	return {record: row.id,field: field.name,resource: ticket.id,echo: fn.id};
}
/**
 * Identify the field-specific results and zero leaked owners.
 *
 * @param alternate - React and the worker exercise a different wide Ticket.
 */
export const ticketFieldResult=alternate=>{const wide=String((1n<<130n)+(alternate?9n:7n));return {zero: "0",wide,rejected: ["lookalike","released"],recovery: wide,after: 0};};
/**
 * Check the three actual browser contexts, not a Node result copied between them.
 *
 * @param value - Independent page, React interaction and module worker observations.
 */
export function checkTicketFieldBrowser(value)
{
	assert.deepEqual(value,{page: ticketFieldResult(false),react: ticketFieldResult(true),worker: ticketFieldResult(true)});
}

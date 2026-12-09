/** @file Identify resource, refinement and erased proof positions in the packaged owned-record model, independently of the consumer language. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
const moduleName="OwnedCheckedRecords", type=moduleName+".Claim";
export const ownedModuleSource="65226b9f8cafb1ff9e5c54dd680efc2939158fd9c4be1da2aaf8c069c1e1eb89";
const once=xs=>{assert.equal(xs.length,1);return xs[0];};
const prefix=moduleName+".";
const one = (a, check) => { const hits = a.filter(check); assert.equal(hits.length, 1); return hits[0]; };
const named = (m, name) => one(m.exports, v => v.bindingId === "lean:" + prefix + name && v.name === prefix + name);
const ticket = t => assert.deepEqual([t.kind, t.name, t.lean], ["resource", prefix + "Ticket", prefix + "Ticket"]);

/**
 * Require the compiled public signature, not a nested Ticket somewhere in the model.
 *
 * @param model - Model bound to the installed and reproduced package set.
 * @param full - Whether echoClaim and echoGrant are public here.
 */
export function ownedRecordSites(model, full)
{
	const reader = named(model, "serial");
	assert.equal(reader.parameters.length, 1);
	ticket(reader.parameters[0].type); ticket(named(model, "newTicket").result);
	const sites = {parameter: "serial/0", result: "newTicket/result"};
	if(!full) return sites;
	for(const [type, field] of [["Claim", "holder"], ["Grant", "weight"]])
	{
		const fn = named(model, "echo" + type);
		assert.equal(fn.parameters.length, 1);
		for(const [incoming, graph] of [[true, fn.parameters[0].type], [false, fn.result]])
		{
			assert.equal(graph.kind, "owned-graph");
			// Incoming records run a checked constructor. Lean's returned value is already proved.
			if(incoming) assert.deepEqual([graph.root.kind, graph.root.base.name, graph.root.predicate],
				["refinement", prefix + type, {constructor: prefix + "mk" + type, kind: "checked-record"}]);
			else assert.deepEqual([graph.root.kind, graph.root.name], ["reference", prefix + type]);
			const rec = one(graph.types, t => t.kind === "record" && t.name === prefix + type);
			const member = one(rec.fields, f => f.name === field && f.projection === prefix + type + "." + field);
			if(field === "holder") ticket(member.type);
			else assert.deepEqual([member.type.kind, member.type.base.kind, member.type.base.lean, member.type.predicate],
				["refinement", "primitive", "Nat", {kind: "subtype", constructor: incoming ? prefix + "checkedPositive" : null}]);
		}
	}
	return {...sites, resourceField: "Claim.holder", subtypeField: "Grant.weight"};
}

/**
 * A proved Claim enters the host; its reply goes through mkClaim on the way back to Lean.
 *
 * @param ir - Binding IR from the installed package.
 */
export function erasedClaimCallback(ir)
{
	const fn=once(ir.declarations.filter(d=>d.id==="lean:OwnedCheckedRecords.withClaimCallback")),ref={kind: "named",id: "lean:"+type};
	assert.equal(fn.parameters.length,2);assert.deepEqual([fn.parameters[0].type,fn.result.type],[ref,ref]);
	const declared=fn.parameters[1].type;assert.equal(declared.kind,"named");
	const cb=once(ir.types.filter(t=>t.id===declared.id && t.kind==="callback"));
	assert.deepEqual([cb.callable.parameters.map(p=>p.type),cb.callable.result.type],[[ref],ref]);
	const policy=fn.source.extensions["lean-lang.org/export-contract"].parameters[1].callable;
	const incoming=once(policy.parameters);assert.equal(incoming.ownership,"borrow");assert.equal(incoming.refinement,undefined);
	const reply=policy.result;assert.deepEqual([reply.ownership,reply.refinement.name,reply.refinement.kind,reply.refinement.constructor],
		["lease",type,"checked-record",moduleName+".mkClaim"]);
	return {export: fn.id,callback: cb.id,argument: "proved Claim",reply: reply.refinement.constructor};
}

/**
 * Trace the erased proof field to the exact source module and callback contract.
 *
 * @param model - Compiled model from the package.
 * @param lean - Original Lean module bytes.
 * @param full - Whether the full author configuration is exposed.
 * @param layout - Expected source path layout for this package.
 */
export function ownedClaimContract(model,lean,full,layout="php-wasm")
{
	assert.equal(sha256(lean),ownedModuleSource);
	assert.ok(["php-wasm","native"].includes(layout));
	const original=once(model.sourceIdentity.modules.filter(m=>m.module===moduleName)).source;
	assert.deepEqual([original.path,original.bytes,original.sha256],[(layout==="php-wasm"?"root/":"")+"OwnedCheckedRecords.lean",lean.length,ownedModuleSource]);
	const ir=model.bindingIr, record=once(ir.types.filter(t=>t.id==="lean:"+type));
	assert.deepEqual([record.kind,record.source.declaration,record.source.extensions["lean-lang.org/erased-proofs"]],
		["record",type,{fields: ["bounded"]}]);
	assert.deepEqual(record.fields.map(f=>[f.name,f.type]),[["holder",{kind: "named",id: "lean:OwnedCheckedRecords.Ticket"}],["quota",{kind: "primitive",name: "nat"}]]);
	const echo=ir.declarations.filter(d=>d.id==="lean:OwnedCheckedRecords.echoClaim");
	assert.equal(echo.length,full?1:0);
	if(full)
	{
		const [f]=echo, ref={kind: "named",id: record.id};
		assert.deepEqual([f.parameters.map(p=>p.type),f.result.type],[[ref],ref]);
		const ctor=once(f.source.extensions["lean-lang.org/export-contract"].parameters).refinement;
		assert.deepEqual([ctor.kind,ctor.constructor],["checked-record",moduleName+".mkClaim"]);
	}
	const callback=full?erasedClaimCallback(ir):null;
	if(!full) assert.equal(ir.declarations.some(d=>d.id==="lean:OwnedCheckedRecords.withClaimCallback"),false);
	return {record: record.id,erased: "bounded",fields: ["holder","quota"],constructor: full?moduleName+".mkClaim":null,callback};
}

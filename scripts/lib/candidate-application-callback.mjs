/** @file Distinguish forwarded host registrations from the Lean-created functions with the same type. */
import assert from "node:assert/strict";
import {tariffContract} from "./candidate-tariff.mjs";

export const applicationFiles={
	"calls.mjs": "npm-application-functions/calls.mjs"
	, "typed.mts": "npm-application-functions/typed.mts"
	, "calls.d.mts": "npm-application-functions/calls.d.mts"
	, "page.mjs": "javascript-host-record/page.mjs"
	, "worker.mjs": "javascript-host-record/worker.mjs"
	, "observer.mjs": "structured-types/tariff-observer.mjs"
};
export const applicationPlacements=["callback/result","callback/callback-parameter","callback/callback-result"];
const uint={kind: "primitive",name: "uint32"};
const one=xs=>{assert.equal(xs.length,1);return xs[0];};

/**
 * Match all three forwarding sites in the installed package, including their ownership.
 *
 * @param ir - Compiled or independently reviewed binding contract.
 */
export function applicationContract(ir)
{
	const common=tariffContract(ir),decl=n=>one(ir.declarations.filter(d=>d.id==="lean:Owned."+n && d.source.declaration==="Owned."+n));
	const pass=decl("passApplicationQuote"),visit=decl("visitApplicationQuote"),fn={kind: "named",id: common.function};
	const site=(s,type,own,scope)=>assert.deepEqual([s.type,s.ownership,s.lifetime?.scope],[type,own,scope]);
	assert.equal(pass.parameters.length,1);site(pass.parameters[0],fn,"borrow","call");site(pass.result,fn,"lease","explicit");
	assert.equal(visit.parameters.length,3);site(visit.parameters[0],fn,"borrow","call");assert.deepEqual(visit.parameters[2].type,uint);assert.deepEqual(visit.result.type,uint);
	const arg=visit.parameters[1];assert.equal(arg.type.kind,"named");site(arg,arg.type,"borrow","call");
	const visitor=one(ir.types.filter(t=>t.id===arg.type.id));assert.deepEqual([visitor.kind,visitor.representation],["callback","identity"]);
	const signature=visitor.callable;assert.equal(signature.parameters.length,2);site(signature.parameters[0],fn,"borrow","call");
	assert.deepEqual([signature.parameters[1].type,signature.result.type],[uint,uint]);
	return {pass: pass.id,visit: visit.id,visitor: visitor.id,chooser: common.chooser,function: fn.id,placements: [...applicationPlacements]};
}
const result=base=>({value: base+2,calls: 3,errorPreserved: true,staleCalls: 0,after: 0});
/**
 * Check the live callback and subsequent expiry in each browser realm.
 *
 * @param browser - Original observations.
 */
export function checkApplicationBrowser(browser)
{
	assert.deepEqual(browser,{page: result(40),react: result(70),worker: result(70)});
}
/**
 * Confirm both numerical observer traces and strict typed registration forwarding.
 *
 * @param report - Observations from the relocated installation.
 * @param sources - Pinned client file hashes.
 */
export function checkApplicationReport(report,sources)
{
	assert.deepEqual(Object.keys(sources).sort(),Object.keys(applicationFiles).sort());
	for(const h of Object.values(sources)) assert.match(h,/^[a-f0-9]{64}$/u);
	assert.deepEqual(report.sourceHashes,sources);assert.deepEqual(report.node,result(40));
	assert.deepEqual(report.typescript,{...result(40),typedValue: 903});checkApplicationBrowser(report.browser);
}

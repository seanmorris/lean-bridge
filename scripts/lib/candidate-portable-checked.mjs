/** @file Pin the recovered author reviews and the runtime observations for portable checked callbacks. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkedCallbackCases} from "./candidate-npm-checked-positions.mjs";

export const portableChecked={
	"callback-checked-record": {file: "record",helper: "callbackCheckedRecord",name: "callback-checked-records",review: "ac43fd58f3961ff5d5f5ec5bc95ffddd25af10d03e05281826a5211fce33d0d8",trees: {ordinary: "7da37d84fe13b9a092790869d070890c5c992bfe7273b5c3ed28342f826e6af5",reviewed: "4ba8c0d1e23ffa300b2c169c41687b42ed80ed126b1ad3ab1f4e33d772c9e8f8"}}
	, "callback-subtype": {file: "subtype",helper: "callbackSubtype",name: "callback-subtypes",review: "f668e33a5f9b1ad8ba9033b207701849c013b121626804e92ab78ea8efeb76f2",trees: {ordinary: "59a965be8493fa1e683ce8c691b240499abfd72a640bd6ad86c82535229065ff",reviewed: "b2d3d8c2b3421c610e3622c6b23591971318488db75d0c4e4b0652a11607590d"}}
};
/**
 * Match the constructor at both a host return and the input to a Lean-created closure.
 *
 * @param suite - One released callback family.
 * @param ir - Shipped installed binding or submitted author review.
 */
export function portableCheckedContract(suite,ir)
{
	assert.ok(Object.hasOwn(portableChecked,suite));const {module,constructorName,shape}=checkedCallbackCases[suite],record=shape==="checked-record";
	const nat={kind: "primitive",name: "nat"},type=record?{kind: "named",id: "lean:"+module+".Interval"}:nat;
	const fields=["lo","hi"].map(name=>({name,refinement: null})),constructor=module+"."+constructorName;
	const refinement=c=>record?{kind: shape,constructor: c,name: module+".Interval",fields}:{kind: shape,constructor: c};
	const one=(list,id)=>{const matches=list.filter(x=>x.id===id);assert.equal(matches.length,1,id);return matches[0];};
	if(record)assert.deepEqual(one(ir.types,type.id).fields.map(v=>[v.name,v.type]),fields.map(v=>[v.name,nat]));
	for(const [name,host] of [["callHost",true],["makeClosure",false]])
	{
		const fn=one(ir.declarations,"lean:"+module+"."+name),site=host?fn.parameters[0]:fn.result,cb=one(ir.types,site.type.id);
		assert.deepEqual([site.type.kind,site.ownership,site.lifetime.scope,cb.kind,cb.representation],["named",host?"borrow":"lease",host?"call":"explicit","callback","identity"]);
		assert.deepEqual([cb.callable.parameters.map(p=>p.type),cb.callable.result.type],[[type],host?type:nat]);
		assert.deepEqual(cb.source.extensions["lean-lang.org/refinements"],{parameters: [refinement(host?null:constructor)],result: host?refinement(constructor):record?null:refinement(null)});
	}
	return {shape,constructor,positions: ["callback-parameter","callback-result"],payload: record?["lo","hi"]:["nat"]};
}
/**
 * Never bootstrap a reviewed author from the ordinary compile being assessed.
 *
 * @param suite - Selected checked family.
 * @param path - File recovered from the earlier npm release's source manifest.
 */
export async function readPortableCheckedReview(suite,path)
{
	const b=await readFile(path);assert.equal(sha256(b),portableChecked[suite].review);const ir=JSON.parse(b);assert.equal(b.toString(),canonicalJson(ir));portableCheckedContract(suite,ir);return ir;
}
/**
 * The CSV records actual callback entries, wide return, rejections and recovery.
 *
 * @param suite - Selected checked family.
 * @param profile - Installed public caller.
 */
export function portableCheckedClient(suite,profile)
{
	const r=suite==="callback-checked-record",wide=(1n<<130n)+7n;
	assert.ok(Object.hasOwn(portableChecked,suite) && ["python","ruby","rust"].includes(profile));
	return {module: "lean_"+checkedCallbackCases[suite].module.toLowerCase(),resolvePython: true,success: suite+"-language-ok",checks: (r?26:15)+(profile==="rust"?2:0),boundary: (r?["record",1,3,wide,1,0,3]:["subtype",1,wide,2,1,3]).join(",")+"\n"};
}
/**
 * Compare relocated observations with the precision and rejection contract for this client.
 *
 * @param suite - Checked record or Subtype.
 * @param profile - Host that executed the original public API.
 * @param run - Original outputs plus the supplemental client's outputs at both locations.
 */
export function checkPortableCheckedObservations(suite,profile,run)
{
	const policy=portableCheckedClient(suite,profile),original=policy.success+":"+policy.checks+"\n";
	assert.deepEqual(run.observations.map(o=>o.relocated),[false,true]);
	for(const o of run.observations)assert.deepEqual(o.outputs,[original,policy.boundary]);
}

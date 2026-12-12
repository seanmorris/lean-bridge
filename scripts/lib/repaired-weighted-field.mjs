/** @file Identify Weighted.weight independently of the enclosing record's second check. */
import assert from "node:assert/strict";

export const weightSource="8e6babb2f13a48d39de6158814b75f54c59173780e1310f2fa521cdd110909b7";
export const weightClients={python: {ext: "py",digest: "29b88e49216fc7d4c7ed3d5bea4b131f4defb9963ed39ad7e9db0dc326200ed5"},ruby: {ext: "rb",digest: "5e1b62ce79e43043b340a74484db574e1899d37b6e9c5987ce842c23bc5bb569"},rust: {ext: "rs",digest: "baf0297108f993e34272f32adc1e18f9b26dac4b19c5a317e90b8f2b0f2bd367"}};
const mod="CallbackCheckedRecords",record=mod+".Weighted";
export const weightSite={record,field: "weight",type: "subtype",constructor: mod+".checkedPositive",enclosing: mod+".mkWeighted"};
/**
 * Verify the two public exports' callback types and the field-specific constructor in each direction.
 *
 * @param ir - Public binding IR shipped in the wheel, gem or crate.
 */
export function weightedFieldSite(ir)
{
	const one=(list,id)=>{const found=list.filter(v=>v.id===id);assert.equal(found.length,1,id);return found[0];};
	const weighted=one(ir.types,"lean:"+record),nat={kind: "primitive",name: "nat"},type={kind: "named",id: weighted.id};
	assert.deepEqual([weighted.kind,weighted.representation,weighted.fields.map(f=>[f.name,f.type])],["record","copied",[["weight",nat],["limit",nat]]]);
	const ref=input=>({kind: "checked-record",name: record,constructor: input?weightSite.enclosing:null,fields: [{name: "weight",refinement: {kind: "subtype",constructor: input?weightSite.constructor:null}},{name: "limit",refinement: null}]});
	for(const host of [true,false])
	{
		const f=one(ir.declarations,"lean:"+mod+"."+(host?"callHostNested":"makeNestedClosure"));
		const site=host?f.parameters[0]:f.result,cb=one(ir.types,site.type.id);
		assert.deepEqual([cb.kind,cb.callable.parameters.map(p=>p.type),cb.callable.result.type],["callback",[type],host?type:nat]);
		assert.deepEqual(cb.source.extensions["lean-lang.org/refinements"],{parameters: [ref(!host)],result: host?ref(true):null});
	}
	return {...weightSite};
}

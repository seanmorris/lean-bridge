/** @file Separate repeatable earlier observations from cases that still need a first installed witness. */
import assert from "node:assert/strict";
import {partitionRepairProgress} from "./workshop-package-repair-observations.mjs";

/**
 * Keep the identity of earlier receipts; older inventory references are investigation hints only.
 *
 * @param matched - Earlier product's installed witnesses by matrix case.
 * @param remaining - Earlier unobserved cases and their frozen source hints.
 * @param current - Verified installations for the repaired product.
 */
export function repairEvidenceWorklist(matched,remaining,current)
{
	const summary=partitionRepairProgress(Object.keys(matched),remaining.map(r=>r.id),current);
	const now=new Set(current),byProfile={},byShape={},earlierOnly=[],unverifiedOnBoth=[];
	const add=(id,key)=>{
		const parts=id.split("/");assert.equal(parts.length,4);assert.ok(parts.every(Boolean));
		assert.ok(["ordinary-source","reviewed-ir"].includes(parts[2]));
		for(const [table,name] of [[byProfile,parts[0]],[byShape,parts[1]]])
			(table[name]??={earlierOnly: 0,unverifiedOnBoth: 0})[key]++;
	};
	const references=refs=>{
		assert.ok(Array.isArray(refs)&&refs.every(r=>typeof r==="string"&&r.length>0));return [...new Set(refs)].sort();
	};
	for(const id of Object.keys(matched).sort())if(!now.has(id))
	{
		const earlierReceipts=references(matched[id]);assert.ok(earlierReceipts.length>0,id);
		earlierOnly.push({id,earlierReceipts});add(id,"earlierOnly");
	}
	for(const {id,previousSources} of [...remaining].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0))if(!now.has(id))
	{
		unverifiedOnBoth.push({id,investigationHints: references(previousSources)});add(id,"unverifiedOnBoth");
	}
	assert.deepEqual([earlierOnly.length,unverifiedOnBoth.length],[summary.earlierOnly,summary.unverifiedOnBoth]);
	return {byProfile,byShape,earlierOnly,unverifiedOnBoth};
}

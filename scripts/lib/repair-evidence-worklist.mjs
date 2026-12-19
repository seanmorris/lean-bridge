/** @file Separate repeatable earlier observations from cases that still need a first installed witness. */
import assert from "node:assert/strict";
import {partitionRepairProgress} from "./workshop-package-repair-observations.mjs";
import {candidateGapRows} from "./candidate-release-gaps.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

/**
 * Locate installed calls that still lack an accepted reference mapping.
 * An audit group is a lead for review, never a source of host types.
 *
 * @param cells - Independently expanded consumer type-surface positions.
 * @param index - Detailed process index from the checked release.
 */
export function referenceReview(cells,index)
{
	const sources=new Map();
	for(const kind of ["cases","originalCases"])
		for(const [group,ids] of Object.entries(index[kind]))
			for(const id of ids)
			{
				assert.ok(!sources.has(id),"Ambiguous process evidence: "+id);
				sources.set(id,{kind,group});
			}
	const rows=[],byGroup=new Map();
	let installed=0,withoutObservation=0;
	for(const cell of cells)
	{
		if(cell.requirement==="reviewed-exclusion"
			|| (cell.requirement==="required-erasure"&&cell.position==="result"))continue;
		const {id,observation,hostType,stages}=cell;
		const source=sources.get(id);
		assert.ok(source,"Missing process evidence: "+id);
		sources.delete(id);
		installed++;
		if(stages.installedExecution.state==="passed")continue;
		const outstanding=Object.entries(stages).filter(([,stage])=>stage.state!=="passed")
			.map(([name,stage])=>[name,stage.state]);
		rows.push({id,...source,observation,hostType,outstanding: Object.fromEntries(outstanding)});
		if(observation===null)withoutObservation++;
		byGroup.set(source.group,(byGroup.get(source.group)??0)+1);
	}
	assert.equal(sources.size,0,"Unexpected process evidence: "+sources.keys().next().value);
	rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
	return {
		installed, pending: rows.length, withoutObservation
		, pendingIdsSha256: sha256(canonicalJson(rows.map(row=>row.id)))
		, byGroup: Object.fromEntries([...byGroup].sort()), rows
	};
}

/**
 * Match each current requirement to exactly one independently authenticated witness.
 * No receipt from the earlier product is an input to this check.
 *
 * @param inventory - Current type-surface document, including reviewed exclusions.
 * @param installed - Verified public calls on the repaired product.
 * @param controls - Verified pre-backend proof result refusals on that product.
 */
export function requireInstalledMatrix(inventory,installed,controls)
{
	const calls=new Set(installed),refusals=new Set(controls),profiles={};
	assert.equal(calls.size,installed.length,"Duplicate installed position");
	assert.equal(refusals.size,controls.length,"Duplicate compiler control");
	const missing=[];
	for(const row of candidateGapRows(inventory,new Map()))
	{
		if(row.requirement==="reviewed-exclusion")continue;
		const profile=profiles[row.profile]??={installed: 0,compilerOnly: 0};
		const compilerOnly=row.family==="proof"&&row.position==="result";
		if(!(compilerOnly?refusals:calls).delete(row.id))missing.push(row.id);
		else if(compilerOnly)profile.compilerOnly++;
		else profile.installed++;
	}
	assert.equal(missing.length,0,"Missing repaired witnesses: "+missing.slice(0,10).join(", "));
	assert.equal(calls.size,0,"Unexpected installed position: "+calls.values().next().value);
	assert.equal(refusals.size,0,"Unexpected compiler control: "+refusals.values().next().value);
	return profiles;
}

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

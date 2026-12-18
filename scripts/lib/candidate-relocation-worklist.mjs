/** @file Group outstanding default deployments by the exact installed evidence that can supply a downstream test. */
import assert from "node:assert/strict";

const total=rows=>Object.values(rows).reduce((a,b)=>a+b,0);
const inc=(m,k)=>{m[k]=(m[k]??0)+1;};
/**
 * This is a scheduling aid. One receipt may cover several libraries, author routes and caller programs.
 * A companion receipt is part of the same witness, not an alternative to the primary receipt.
 *
 * @param rows - Validated candidate matrix (including qualified and excluded rows).
 * @param gate - Full release verdict for those rows.
 * @param audit - Original source review of how each native consumer was linked.
 * @param primary - Optional primary receipt to inspect.
 */
export function relocationWorklist(rows,gate,audit,primary)
{
	assert.equal(gate.candidate,audit.candidate);
	const want=[...gate.cells.missingDefaultRelocationWitness,...gate.cells.unreviewedSystemWitness];
	const remaining=new Set(want);assert.equal(remaining.size,want.length);
	const groups=new Map(),choices=new Map(),byHostRoute={};
	for(const r of rows)
	{
		assert.ok(!choices.has(r.id),"Duplicate open row: "+r.id);
		if(!remaining.delete(r.id))continue;
		assert.ok(!Object.hasOwn(audit.defaultWitnessById,r.id));assert.ok(r.candidateSlices.length&&r.requirement!=="reviewed-exclusion");
		const route=r.profile+"/"+r.path;inc(byHostRoute,route);
		const refs=new Set();
		for(const s of r.candidateSlices)
		{
			const names=s.alsoEvidence?[s.evidence,s.alsoEvidence]:[s.evidence];
			for(const n of names)assert.match(n,/^[a-z0-9-]+$/u);
			assert.equal(new Set(names).size,names.length);
			const key=names.join("+");if(refs.has(key))continue;
			refs.add(key);
			if(!groups.has(key))groups.set(key,{names,source: audit.groups[s.evidence]??null,byHostRoute: {},rows: [],sole: 0,assigned: []});
			const g=groups.get(key);inc(g.byHostRoute,route);g.rows.push(r.id);
		}
		choices.set(r.id,[...refs].sort());
		if(refs.size===1)groups.get([...refs][0]).sole++;
	}
	assert.equal(remaining.size,0);assert.equal(total(byHostRoute),want.length);
	const ranked=[...groups.entries()].sort(([ak,a],[bk,b])=>Number(b.sole>0)-Number(a.sole>0)||b.rows.length-a.rows.length||ak.localeCompare(bk));
	const order=new Map(ranked.map(([k],i)=>[k,i]));let mandatoryCover=0;
	for(const [id,options] of choices)
	{
		const g=groups.get(options.toSorted((a,b)=>order.get(a)-order.get(b))[0]);g.assigned.push(id);
		if(g.sole)mandatoryCover++;
	}
	assert.equal(ranked.reduce((sum,[,v])=>sum+v.assigned.length,0),want.length);
	const entries=ranked.map(([key,g])=>({key,receipts: g.names,positions: g.rows.length,sole: g.sole,assigned: g.assigned.length,byHostRoute: g.byHostRoute,sourceReview: g.source}));
	const shared=[...choices.values()].filter(c=>c.length>1).length,mandatory=ranked.filter(([,g])=>g.sole>0).length;
	const header={candidate: gate.candidate,scope: "existing-consumer-rerun-leads-no-credit",openPositions: want.length,byHostRoute,receiptBundles: groups.size,positionsWithAlternatives: shared,mandatoryBundles: mandatory,coveredByMandatoryBundles: mandatoryCover};
	if(primary===undefined)return {...header,entries};
	const selected=entries.filter(e=>e.key===primary||e.receipts[0]===primary);assert.equal(selected.length,1,"Expected one open receipt bundle: "+primary);
	const [entry]=selected,g=groups.get(entry.key),assigned=new Set(g.assigned);
	return {...header,entry,rows: g.rows.toSorted().map(id=>({id,assigned: assigned.has(id),options: choices.get(id)}))};
}

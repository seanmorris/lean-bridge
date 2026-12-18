/** @file Admit only the checked callback positions observed in all three package managers on both author routes. */
import assert from "node:assert/strict";
import {checkedCallbackCases} from "./candidate-npm-checked-positions.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {repairedPortableOrigin} from "./candidate-checked-replay-lanes.mjs";
import {checkPortableCheckedObservations,portableChecked} from "./candidate-portable-checked.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Recompute positions from the independently checked receipt. The ledger separately binds the exact receipt bytes.
 *
 * @param suite - One immutable checked-record or scalar-subtype suite.
 * @param r - Reconstructed original uploads and independent package installations.
 */
export function portableRepairPositions(suite,r)
{
	assert.ok(Object.hasOwn(portableChecked,suite));const policy=portableChecked[suite],s=checkedCallbackCases[suite],hosts=Object.keys(finLanguages),origin=repairedPortableOrigin;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.run,r.job,r.attempt,r.conclusion,r.donorReview,r.qualified],[1,"reinstalled-named-portable-"+suite,workshopPackageProduct,origin.verifier,origin.run,origin.job,1,"success",policy.review,hosts]);
	const routes=["ordinary","reviewed"],positions=["callback-parameter","callback-result"],shapes=[s.shape],keys=[];
	assert.deepEqual(Object.keys(r.routes).sort(),routes);assert.deepEqual(Object.keys(r.uploads).sort(),routes);
	const {ordinary,reviewed}=r.routes;for(const k of ["sourceTree","receipt","model"])assert.notEqual(ordinary[k],reviewed[k]);
	for(const k of ["sourceSet","contract","tools","vendor"])assert.deepEqual(ordinary[k],reviewed[k]);
	if(s.shape==="checked-record")shapes.push("proof");
	for(const route of routes)
	{
		const row=r.routes[route],a=r.uploads[route];
		assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=205*2**20);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.deepEqual([row.route,row.sourceTree,row.comparison,row.unavailable],[route,policy.trees[route],a.comparison,[]]);
		const c=row.contract;assert.deepEqual([c.shape,c.constructor,c.positions],[s.shape,s.module+"."+s.constructorName,positions]);
		if(s.shape==="checked-record")assert.deepEqual(row.proof,{record: "lean:"+s.module+".Interval",declaration: "lean:"+s.module+".callHost",constructor: c.constructor,erased: "ordered",payload: ["lo","hi"],positions});
		else assert.equal(row.proof,undefined);
		for(const group of [row.runs,row.local,row.packages])assert.deepEqual(Object.keys(group).sort(),hosts);
		for(const h of hosts)
		{
			const p=row.packages[h];assert.equal(p.target,finLanguages[h].target);
			for(const k of ["sourceTree","model","binding","runtime","contract"])assert.deepEqual(p[k],row[k]);
			assert.notEqual(p.archive,r.routes[route==="ordinary"?"reviewed":"ordinary"].packages[h].archive);
			const runs=h==="python"?row.runs[h]:[row.runs[h]],local=h==="python"?row.local[h]:[row.local[h]];assert.equal(local.length,runs.length);
			if(h==="python")assert.deepEqual(runs.map(v=>v.version),["3.11.18","3.12.16"]);
			for(const [i,trace] of runs.entries())
			{
				checkPortableCheckedObservations(suite,h,trace);assert.equal(trace.archive,p.archive);
				assert.deepEqual(trace.resolution.requested,[policy.name+(h==="python"?"==":"=")+"1.0.0"]);
				if(h!=="ruby")assert.equal(trace.inner,p.inner);
				comparePortableInstalls(h,trace,local[i]);
			}
			for(const shape of shapes)for(const site of positions)keys.push([h,shape,route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));
		}
	}
	assert.notEqual(r.uploads.ordinary.id,r.uploads.reviewed.id);assert.notEqual(r.uploads.ordinary.digest,r.uploads.reviewed.digest);
	assert.equal(new Set(keys).size,s.shape==="checked-record"?24:12);return keys.sort();
}

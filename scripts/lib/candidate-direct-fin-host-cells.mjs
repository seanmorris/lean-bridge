/** @file Require two complete installed trials on each author route before crediting a direct Fin profile. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
/**
 * Register verified positions for the selected host's direct Fin arguments and results.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 * @param lane - Host-specific package checks and expected source identities.
 */
export function addDirectFinHostCells(exact,ledger,read,lane)
{
	const p=ledger[lane.pin];if(!p)return 0;const raw=read(lane.name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.receipt);
	assert.deepEqual([ledger.candidate,r.scope,r.schemaVersion,r.hosted.run,r.hosted.job,r.hosted.attempt],[corpusCandidate,"replayed-"+lane.name,1,p.run,p.job,1]);
	[p.run,p.job,p.voComment].forEach(positive);digest(p.log);digest(p.comparison);assert.deepEqual([r.log,r.comparison],[p.log,p.comparison]);
	const groups={},keys=[],ids=new Set(),trials=new Set(),receipts=new Set(),components=new Set();
	for(const v of [r.routes,r.hosted.uploads,p.uploads,p.originals,p.packageFacts])assert.deepEqual(Object.keys(v).sort(),directFinRoutes);
	for(const route of directFinRoutes)
	{
		const {group,release,packages,originals}=r.routes[route],u=p.uploads[route];
		assert.deepEqual(r.hosted.uploads[route],u);positive(u.id);positive(u.bytes);assert.ok(u.bytes<=lane.maxMiB*2**20);assert.match(u.zip,/^sha256:[0-9a-f]{64}$/u);ids.add(u.id);
		groups[route]=hash(group);assert.deepEqual([group.route,group.candidate,group.verifier,hash(group.sources),group.bounds],[route,corpusCandidate,lane.verifier,lane.sources,lane.bounds]);
		assert.equal(release.sourceTree,lane.trees[route]);["binding","model","receipt"].forEach(k=>digest(release[k]));receipts.add(release.receipt);
		assert.equal(hash({release,packages}),p.packageFacts[route]);const component=lane.check(release,packages,group.tools);digest(component);components.add(component);
		// Distinct original records, not copies of the compact summary.
		assert.equal(originals.length,2);const rows=originals.map((t,i)=>lane.trial(t,route,["first","second"][i],release,packages));assert.deepEqual(group.trials,rows);
		assert.equal(rows[0].semantic,rows[1].semantic);assert.deepEqual(rows.map(v=>v.original),p.originals[route]);rows.forEach(v=>trials.add(v.original));
		for(const pos of ["parameter","result"])keys.push(lane.profile+"/fin/"+route+"/"+pos);
	}
	assert.equal(hash(groups),r.comparison);assert.deepEqual([ids.size,trials.size,receipts.size,components.size],[2,4,2,2]);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: lane.name,voComment: p.voComment});return keys.length;
}

/** @file Map a verified pair of installations to positions; do not count result-only runs or Python's existing subtype cell twice. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fieldHosts,fieldRoutes,portableOwnedTrees,ownedFieldDigest as hash} from "./candidate-portable-owned-fields.mjs";

const hex=x=>assert.match(x,/^[a-f0-9]{64}$/u);
const keys=(o,expected)=>assert.deepEqual(Object.keys(o).sort(),[...expected].sort());

/**
 * Validate the installed evidence for owned fields in portable packages.
 *
 * @param r - Recorded package and application evidence for owned fields in portable packages.
 */
export function portableOwnedFieldKeys(r)
{
	const {candidate,verifier,inputs,trials,packages,hosted}=r;
	assert.deepEqual([r.schemaVersion,r.scope,candidate,verifier,hosted.run,hosted.job,hosted.attempt],[
		1,"installed-portable-owned-fields",corpusCandidate
		, "c0ddd0d59afd8877a95768588cdcd1bba6131799",48341166603,148435700315,1]);
	assert.equal(hash(inputs),"a82bea8f7cace59f8522bfa96544ab11ea7b9589934ec5af58d3156c1da62762");hex(r.log);
	keys(hosted.uploads,["control",...fieldRoutes]);
	assert.equal(new Set(Object.values(hosted.uploads).map(u=>u.upload)).size,5);
	for(const [k,u] of Object.entries(hosted.uploads))
	{
		assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k==="control"?16:384)*2**20);
		assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);
	}
	assert.deepEqual(trials.map(t=>[t.pass,t.python]),[["first","3.11.18"],["second","3.12.16"]]);
	assert.deepEqual(trials[0].cases,trials[1].cases);assert.notEqual(trials[0].report,trials[1].report);
	for(const t of trials)
	{hex(t.report);hex(t.tap);keys(t.cases,fieldRoutes);}
	assert.equal(hash({schemaVersion: 1,candidate,verifier,inputs,trials}),r.comparison);
	keys(packages,fieldRoutes);
	const cells=[],receipts=new Set(),archives=new Set();
	for(const route of fieldRoutes)
	{
		const full=route.endsWith("-full"),path=route.startsWith("ordinary-")?"ordinary-source":"reviewed-ir";
		const a=inputs.routes[route],c=trials[0].cases[route],packs=packages[route];
		assert.equal(c.tree,portableOwnedTrees[route]);hex(c.receipt);hex(c.binding);receipts.add(c.receipt);keys(c.hosts,fieldHosts);keys(packs,fieldHosts);
		assert.deepEqual(a.sites,[{record: "Claim",field: "holder",shape: "resource",type: "Ticket"},...(full?[{record: "Grant",field: "weight",shape: "subtype",type: "Positive"}]:[])]);
		for(const host of fieldHosts)
		{
			const s=c.hosts[host],p=packs[host],n=host==="rust"?(full?218:3):(full?219:5);
			assert.deepEqual([s.checks,s.relocated,s.source],[n,n,a.callers[host].sha256]);
			keys(p,["archive","inner","files","model","binding","runtime","sourceTree","contract","publicFiles","libraries",...(host==="rust"?["lock"]:[])]);
			for(const x of Object.values(p))hex(x);
			assert.deepEqual([p.archive,p.model,p.binding,p.runtime,p.sourceTree],[s.archive,s.model,c.binding,s.runtime,c.tree]);archives.add(p.archive);
			if(full)
			{
				cells.push([host,"resource",path,"field"].join("/"));
				if(host!=="python")cells.push([host,"subtype",path,"field"].join("/"));
			}
		}
	}
	assert.equal(receipts.size,4);assert.equal(archives.size,12);assert.equal(new Set(cells).size,10);return cells;
}

/**
 * Register verified positions for owned fields in portable packages.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPortableOwnedFieldCells(exact,ledger,read)
{
	const pin=ledger.portableOwnedFields;if(!pin)return 0;assert.equal(ledger.candidate,corpusCandidate);
	const name="portable-owned-fields",raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(pin.sha256,"f57841e32c4f411a9b0e98e3ccb25f2cfa10b31f252ba501c8b2b4eddc53ef90");assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([pin.hosted,pin.log,pin.comparison,pin.voComment],[r.hosted,r.log,r.comparison,6322]);
	assert.deepEqual(pin.verification,{run: 48349529923,job: 148465899213,artifact: 16308786173});
	const keys=portableOwnedFieldKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}

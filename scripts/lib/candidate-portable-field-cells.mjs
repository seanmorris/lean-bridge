/** @file Credit new portable field cases after cross-checking both independent hosted producers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkPortableFieldReport,portableDonorDigest,portableFieldFiles,portableFieldOrigin,referenceDigest} from "./candidate-portable-fields.mjs";

/**
 * Admit only the new callback placements, preserving the 12 earlier closure field and parameter receipts.
 *
 * @param exact - Previously credited positions, not mutated if validation fails.
 * @param ledger - Candidate's evidence inventory.
 * @param read - Reader of original compact receipts.
 */
export function addPortableFieldCells(exact,ledger,read)
{
	const pin=ledger.portableFields;if(!pin)return 0;
	const raw=read("portable-fields"),r=JSON.parse(raw),donor=JSON.parse(read("portable-exchange")),reference=JSON.parse(read("managed-fields"));
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.equal(pin.sha256,"3b55f6a81b9d877fe55397a10504f8b1728c9f04727afe3c87ba12205aa578e8");
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);assert.deepEqual(r.pins,pin.uploads);
	assert.deepEqual([ledger.candidate,r.candidate,r.scope,r.schemaVersion,r.attempt,r.conclusion,r.run,r.job,r.verifier],[corpusCandidate,corpusCandidate,"installed-portable-fields",1,1,"success",portableFieldOrigin.run,portableFieldOrigin.job,portableFieldOrigin.verifier]);
	assert.deepEqual([r.donor,ledger.portableExchange.sha256,ledger.managedFields.sha256],[portableDonorDigest,portableDonorDigest,referenceDigest]);
	assert.deepEqual(r.unavailable,[]);assert.deepEqual(Object.keys(r.groups).sort(),Object.keys(portableFieldFiles));
	const add=new Set(),previous=new Set();
	for(const [host,report] of Object.entries(r.groups))
	{
		checkPortableFieldReport(report,host,donor,r.programs,reference);assert.equal(sha256(canonicalJson(report)),r.pins[host].report);
		for(const pos of r.positions[host]) for(const route of ["ordinary-source","reviewed-ir"])
		{
			const [shape,site]=pos.split("/"),key=[host,shape,route,site].join("/");
			if(pos==="closure/field" || pos==="closure/parameter")
			{assert.deepEqual(exact.get(key),{evidence: "portable-exchange",voComment: ledger.portableExchange.voComment});previous.add(key);continue;}
			assert.ok(!exact.has(key) && !add.has(key),key);add.add(key);
		}
	}
	assert.equal(previous.size,12);assert.equal(add.size,18);
	for(const k of add)exact.set(k,{evidence: "portable-fields",voComment: pin.voComment});return add.size;
}

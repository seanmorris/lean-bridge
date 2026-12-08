/** @file Join a consumer-only run to its independently reproduced release, without re-crediting old positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkManagedFieldReport,fieldConsumers,fieldOrigin,managedDonorDigest} from "./candidate-managed-fields.mjs";

const hash=o=>sha256(canonicalJson(o)),name="managed-fields",donorName="managed-exchange";
/**
 * Admit only genuinely new observations, requiring earlier C# closure field/parameter evidence to stay in place.
 *
 * @param exact - Current position map (not modified on failure).
 * @param ledger - Candidate, producer and consumer receipts.
 * @param read - Compact artifact reader.
 */
export function addManagedFieldCells(exact,ledger,read)
{
	const pin=ledger.managedFields;if(!pin)return 0;
	const bytes=read(name),r=JSON.parse(bytes),original=read(donorName);
	assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.equal(ledger.managedExchange.sha256,managedDonorDigest);assert.equal(sha256(original),managedDonorDigest);assert.equal(r.donor,managedDonorDigest);
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier,r.run,r.job,r.attempt,r.conclusion],[corpusCandidate,corpusCandidate,1,"installed-"+name,fieldOrigin.verifier,fieldOrigin.run,fieldOrigin.job,1,"success"]);
	assert.equal(r.log,"c541ceb3e6807461932909a840d72c6d657f2c208a7c83a714f13ce402ed9368");assert.deepEqual(r.pins,pin.uploads);
	assert.equal(hash(r.programs),"608f9f85531bcc3e608424b45f75bbf7466d89379628e20dc62a6e268e73a19e");assert.equal(hash(r.pins),"e84f5559576315964f1b794e3363ce8628ecaaec7824cbfd6de8fe43e973d2e5");
	assert.equal(hash(r.positions),"50b2404251ddd9d90e85bdd73e48953717eee106c7c68973ffcd7c4b40c14538");
	assert.deepEqual(r.unavailable,[]);assert.deepEqual(Object.keys(r.groups).sort(),Object.keys(fieldConsumers).sort());
	const donor=JSON.parse(original),add=new Set(),existing=new Set();
	for(const [group,hosts] of Object.entries(fieldConsumers))
	{
		const report=r.groups[group];checkManagedFieldReport(report,group,donor,r.programs);assert.equal(hash(report),r.pins[group].report);
		for(const h of hosts) for(const s of r.positions[h]) for(const path of ["ordinary-source","reviewed-ir"])
		{
			const [shape,position]=s.split("/"),key=[h,shape,path,position].join("/");
			if(h==="dotnet" && (s==="closure/parameter" || s==="closure/field"))
			{assert.deepEqual(exact.get(key),{evidence: donorName,voComment: ledger.managedExchange.voComment});existing.add(key);continue;}
			assert.ok(!exact.has(key) && !add.has(key),key);add.add(key);
		}
	}
	assert.equal(existing.size,4);assert.equal(add.size,36);
	for(const k of add) exact.set(k,{evidence: name,voComment: pin.voComment});return add.size;
}

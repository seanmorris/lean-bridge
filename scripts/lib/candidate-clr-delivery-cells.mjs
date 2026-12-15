/** @file Five effect and delivery signatures per author; an object or a stream item alone cannot fill these positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {clrDonor} from "./candidate-clr-worker-delivery.mjs";
import {clrDeliveryLane as lane,checkClrDeliveryReport} from "./candidate-clr-delivery-observations.mjs";
/**
 * Validate the installed evidence for C# effect and worker delivery signatures.
 *
 * @param r - Recorded package and application evidence for C# effect and worker delivery signatures.
 * @param donor - Worker package evidence used to verify the deployed binaries.
 */
export function clrDeliveryKeys(r,donor)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"installed-clr-worker-delivery",corpusCandidate,lane.verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[lane.run,lane.job,1]);assert.match(r.log,/^[a-f0-9]{64}$/u);
	assert.match(r.hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(r.hosted.upload)&&r.hosted.upload>0&&Number.isSafeInteger(r.hosted.bytes)&&r.hosted.bytes>0&&r.hosted.bytes<=2*2**20);
	assert.equal(r.comparison,sha256(canonicalJson(r.report)));checkClrDeliveryReport(r.report,donor,r.closure);
	for(const route of ["ordinary","peer","reviewed"])
	{
		const p=donor.passes.first.packs[route],c=r.closure[route];assert.equal(c["LeanBridge."+(route==="peer"?"Peer":"Workshop")+".dll"],p.dll);
		for(const t of [p.domain,p.ledger])assert.equal(c["runtimes/linux-x64/native/"+t.library],t.sha256);
	}
	return ["ordinary-source","reviewed-ir"].flatMap(route=>["io","eio","declared-error","task","cancellation"].map(s=>"dotnet/"+s+"/"+route+"/signature"));
}
/**
 * Register verified positions for C# effect and worker delivery signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addClrDeliveryCells(exact,ledger,read)
{
	const p=ledger.clrWorkerDelivery;if(!p)return 0;const name="clr-worker-delivery",raw=read(name),r=JSON.parse(raw),donor=read("clr-workers");
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.sha256);assert.equal(p.sha256,"2ef66ba55a3078cc15fc45a6facec47780072a23462419edf5045af8f4cb1fb4");
	assert.equal(ledger.clrWorkers.sha256,clrDonor);assert.equal(sha256(donor),clrDonor);
	assert.deepEqual([p.log,p.comparison,p.hosted],[r.log,r.comparison,r.hosted]);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);
	const keys=clrDeliveryKeys(r,JSON.parse(donor));for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}

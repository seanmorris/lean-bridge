/** @file Only the two direct and two callback positions exercised with distinct live CLR objects. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {clrWorkerPositions} from "./candidate-clr-worker-witness.mjs";
import {clrPasses,clrRoutes,workerHash,workerLane,checkClrWorkerControl} from "./candidate-clr-worker-replay.mjs";

const name="clr-workers",positive=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
/**
 * Validate the installed evidence for CLR worker object crossings.
 *
 * @param r - Recorded package and application evidence for CLR worker object crossings.
 */
export function clrWorkerKeys(r)
{
	const {hosted,control,passes}=r;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"installed-clr-worker-identity",corpusCandidate,workerLane.verifier]);
	assert.deepEqual([hosted.run,hosted.job,hosted.attempt],[workerLane.run,workerLane.job,1]);assert.match(r.log,/^[a-f0-9]{64}$/u);
	const expected=["control",...clrPasses.flatMap(p=>clrRoutes.map(route=>p+"-"+route))],ids=new Set();
	assert.deepEqual(Object.keys(hosted.uploads).sort(),expected.sort());
	for(const [key,a] of Object.entries(hosted.uploads))
	{
		positive(a.upload);positive(a.bytes);assert.ok(a.bytes<=(key==="control"?16:220)*2**20);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);ids.add(a.upload);
	}
	assert.equal(ids.size,expected.length);
	assert.equal(workerHash(control.inputs),"dc4e684664ad0e48675d2d672f7af989cf2230601c0497e4109933557206cffa");
	assert.equal(checkClrWorkerControl(control,passes,control.inputs),r.comparison);
	return ["ordinary-source","reviewed-ir"].flatMap(route=>clrWorkerPositions.map(position=>"dotnet/host-object/"+route+"/"+position));
}
/**
 * Register verified positions for CLR worker object crossings.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addClrWorkerCells(exact,ledger,read)
{
	const p=ledger.clrWorkers;if(!p)return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(raw.toString(),canonicalJson(r));
	assert.equal(sha256(raw),p.sha256);assert.equal(p.sha256,"b135049419f9035eacc75b94d4b41a1679527ce13dd5de22b89a0364ec51c1de");
	assert.deepEqual([r.hosted,r.log,r.comparison],[p.hosted,p.log,p.comparison]);positive(p.voComment);
	const keys=clrWorkerKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}

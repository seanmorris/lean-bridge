/** @file Gate only the installed Ruby worker object crossings and six observed signatures. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkRubyWorkerObservations} from "./candidate-ruby-worker-evidence.mjs";
import {rubyWorkerIds,rubyWorkerSpec} from "./candidate-ruby-worker-trials.mjs";

const name="ruby-workers",hash=o=>sha256(canonicalJson(o));
/**
 * Authenticate the original hosted comparison, two TAP pairs and the independent installed application before awarding positions.
 *
 * @param exact - Existing qualified candidate positions.
 * @param ledger - Release ledger with content-addressed pins and the VO admission note.
 * @param read - Compact receipt reader by stem.
 */
export function addRubyWorkerCells(exact,ledger,read)
{
	const pin=ledger.rubyWorkers;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.receipt);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier],[corpusCandidate,corpusCandidate,1,"installed-ruby-worker-trials",rubyWorkerSpec.verifier]);
	assert.deepEqual([pin.run,pin.job,r.hosted.run,r.hosted.job,r.hosted.attempt],[rubyWorkerIds.run,rubyWorkerIds.job,rubyWorkerIds.run,rubyWorkerIds.job,1]);
	assert.deepEqual([r.log,r.comparison,r.hosted.uploads],[pin.log,pin.comparison,pin.uploads]);
	assert.equal(r.log,"c071d454de0dfdb99daf6b49c781b584c4c396f016cbef32a38ab9e0b4f8e527");
	assert.equal(r.comparison,"7bf9cfdf4e93a28f39361c51b9deba46c064684972a079c71ce91e543478e15d");
	assert.equal(hash(r.hosted.uploads),"d51b1e8632d90186a47ea4e34fe896be53f6b19bbe9c4db1c226af97719ccd70");
	const {inputs,observations,passes}=r.evidence;assert.equal(hash(inputs),"ca439359c125cd06368c178a3476972f837f5fac0d58f01a211c0c1520b66beb");
	const trial={releases: r.releases,observations};
	assert.deepEqual(r.builds,[hash(trial),hash(trial)]);assert.deepEqual(passes.map(p=>p.trial),r.builds);
	assert.equal(hash(passes),"42766bfa76bb5c4e8f46f9657e4028f98a441efa8c19e2abebed492e1403e2e3");
	assert.equal(hash({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,inputs,trials: [trial,trial]}),r.comparison);
	const keys=rubyWorkerClientPositions(r);
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence: name,voComment: pin.voComment});return keys.length;
}
/**
 * Derive positions from the original worker tests, not merely a successfully installed gem.
 *
 * @param r - Recorded package and application evidence for Ruby worker positions.
 */
export function rubyWorkerClientPositions(r)
{
	const {inputs,observations}=r.evidence;
	assert.deepEqual(r.witness.ordinary,r.witness.reviewed);
	assert.equal(hash(r.witness.ordinary),"74b1d2535cf41a7a158b4def2e75bcd5fd9011a18e30a7dac396e317f22602ca");
	const keys=[],result={mapped: [0,4294967295],error: ["Workshop.mapped","host read failed"],peer: 17,scalar: [1,0],cancel: [true,false],callback_calls: 1};
	for(const route of ["ordinary","reviewed"])
	{
		const obs=observations[route],p=r.publicCalls[route],path=route==="ordinary"?"ordinary-source":"reviewed-ir";
		checkRubyWorkerObservations(route,r.releases,obs.positions,obs.errors,inputs);
		assert.deepEqual(p.archives,[r.releases[route].archive.sha256,r.releases.peer.archive.sha256]);
		assert.equal(p.client,"7dd9bec58067fffd76a21951ca5f3914c1e5bed7bc7a2b3faa33b46f08da2245");
		assert.equal(p.tool,"ruby 3.3.12");assert.match(p.interpreter,/^[a-f0-9]{64}$/u);
		assert.equal(p.interpreter,r.publicCalls.ordinary.interpreter);
		assert.deepEqual(p.result,result);assert.equal(p.stdout,sha256(JSON.stringify(result)+"\n"));
		for(const pos of obs.positions.positions) keys.push(["ruby","host-object",path,pos].join("/"));
		for(const shape of ["io","eio","declared-error","task","async-iterator","cancellation"]) keys.push(["ruby",shape,path,"signature"].join("/"));
	}
	assert.equal(keys.length,20);assert.equal(new Set(keys).size,20);return keys;
}

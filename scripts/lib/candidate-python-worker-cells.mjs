/** @file Count one Python position across the two CPython floors only after both have passed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {objectWorkerPositions} from "./candidate-object-worker-positions.mjs";
import {pythonWorkerVerifier} from "./candidate-python-worker-replay.mjs";
import {checkPythonWorkerTrials,pythonWorkerVersions} from "./candidate-python-worker-trials.mjs";

const client="d1b27b96ba5fcfbac76969f999a9373320308603d9095c445c9ca4aa3dcd2adb";
const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Exclude IO, which already has separate evidence, the untested record field and synchronous iterator.
 */
export function pythonWorkerPositions()
{
	return objectWorkerPositions("python");
}
/**
 * Verify the compact observations against the actual job, release comparison and exact archive pins.
 *
 * @param exact - Already qualified release cells.
 * @param ledger - Pinned release evidence.
 * @param read - Original compact receipt reader.
 */
export function addPythonWorkerCells(exact,ledger,read)
{
	const p=ledger.pythonWorkers;if(!p)return 0;assert.equal(ledger.candidate,corpusCandidate);const name="python-workers",raw=read(name);
	assert.equal(sha256(raw),p.receipt);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
	assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.verifier,r.client],["replayed-installed-python-workers",1,corpusCandidate,pythonWorkerVerifier,client]);
	for(const id of [p.run,p.job,p.upload,p.voComment])assert.ok(Number.isSafeInteger(id)&&id>0);
	assert.deepEqual(r.hosted,{run: p.run,job: p.job,attempt: 1,artifact: p.upload,zip: "sha256:"+p.zip,bytes: p.bytes});
	assert.ok(Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=144*2**20);digest(p.zip);assert.equal(r.log,p.log);digest(r.log);
	assert.equal(r.comparison,p.comparison);digest(r.comparison);
	assert.equal(sha256(Object.keys(r.inputs).sort().map(k=>k+"\0"+r.inputs[k]+"\n").join("")),"f478fd61bb0c28f0a561daa48ec42d26bf8068070f86674fb9d7aa4896f29c44");
	assert.deepEqual(Object.keys(p.taps).sort(),["311","312"]);
	const {floors,wheels}=reconcilePythonWorkerTrials(r,p.taps);
	const c={schemaVersion: 1,scope: "installed-python-worker-wheels",candidate: corpusCandidate,verifier: pythonWorkerVerifier,inputs: r.inputs,floors,interpreters: r.interpreters,clientSha256: client,wheels};
	assert.equal(hash(c),r.comparison);
	const keys=pythonWorkerPositions();for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
/**
 * Rebuild both ABI comparisons and the content-addressed wheel inventory from actual installed observations.
 *
 * @param r - Recorded package and application evidence for Python worker positions.
 * @param taps - Optional original TAP outputs for the interpreter trials.
 */
export function reconcilePythonWorkerTrials(r,taps=null)
{
	const floors={},wheels={};
	for(const o of [r.evidence,r.interpreters])assert.deepEqual(Object.keys(o).sort(),["311","312"]);
	for(const f of ["311","312"])
	{
		const {trial,passes,independent,interpreter}=r.evidence[f];digest(interpreter);digest(r.interpreters[f].binary);
		assert.equal(r.interpreters[f].version,pythonWorkerVersions[f].join("."));assert.equal(passes.length,2);
		if(taps)assert.deepEqual(passes.map(v=>v.tap),taps[f]);
		floors[f]=passes.map(v=>{digest(v.tap);assert.equal(v.trial,hash(trial));return v.trial;});
		checkPythonWorkerTrials(f,[trial,trial]);
		assert.deepEqual(Object.keys(independent).sort(),["ordinary","reviewed"]);
		for(const [route,c] of Object.entries(independent))
		{
			assert.deepEqual(c.report.python.slice(0,2),pythonWorkerVersions[f].slice(0,2));assert.equal(c.report.python.length,3);
			assert.deepEqual({...c.report,python: pythonWorkerVersions[f]},trial.clients[route].report);
			assert.deepEqual([c.cold,c.relocated],Array(2).fill(sha256(canonicalizeJsonValue(c.report)+"\n")));
		}
		for(const row of Object.values(trial.releases))for(const a of [row.wheel,row.broker])
		{
			digest(a.sha256);assert.match(a.path,/^archives\/[a-zA-Z0-9._+-]+\.whl$/u);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);
			const k=a.sha256+".whl",meta={name: a.path.slice(9),bytes: a.bytes};if(wheels[k])assert.deepEqual(wheels[k],meta);wheels[k]=meta;
		}
	}
	return {floors,wheels};
}

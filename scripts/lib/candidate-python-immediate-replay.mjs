/** @file Match the original three protocol probes and both downstream processes to two wheel builds per ABI. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {immediatePythonTitle} from "./candidate-python-immediate.mjs";
export const immediatePythonLane={
	tag: "python-immediate"
	, run: 48320261695
	, job: 148360535790
	, verifier: "4f7e3a9b904ecc50fe458b1b78764a9f6480ba41"
	, workflow: "candidate-python-immediate.yml"
	, title: "Install synchronous iterators twice on both CPython ABIs"
	, setup: ["Check out the verifier","Check out the immutable Python producer","Verify immutable sources and prepare the producer"]
	, execution: "Exercise both independent builds on CPython 3.11 and 3.12"};
export const pythonFloors={"311": "3.11.18","312": "3.12.16"},passes=["first","second"],routes=["ordinary","reviewed"];
export const immediateWheelUploads=["control",...Object.keys(pythonFloors).flatMap(f=>passes.map(p=>f+"-"+p))];
const hash=x=>sha256(canonicalJson(x)),keys=(x,ks)=>assert.deepEqual(Object.keys(x).sort(),[...ks].sort());
/**
 * Check the installed Python cursor results against the resolved releases.
 *
 * @param x - Recorded client result.
 * @param p - Recorded producer package set.
 * @param version - Expected package version.
 */
export function checkImmediateObservation(x,p,version)
{
	assert.equal(x.version,version);keys(x.resolved,["component","runtime"]);
	for(const role of ["component","runtime"])
	{const a=p.packs[role];assert.deepEqual(x.resolved[role],{name: a.name,version: a.version,wheel: a.artifact.sha256,requested: role==="component"});}
	const expected={"client.py": "immediate native pulls, both failure phases, affinity and seven finalizers passed\nshutdown closed the final live cursor exactly once\n","fork.py": "child exit left the owner cursor usable\n"};
	assert.deepEqual(x.cold,expected);assert.deepEqual(x.relocated,expected);
}
/**
 * Match the compiler and application observations to the captured test streams.
 *
 * @param c - Recorded application or producer evidence.
 * @param inputs - Pinned source files and tool inputs.
 * @param taps - Terminal test streams from both worker applications.
 * @param events - Ordered events from the hosted job.
 */
export function checkImmediateComparison(c,inputs,taps,events)
{
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,corpusCandidate,immediatePythonLane.verifier,inputs]);
	keys(c.tools,Object.keys(pythonFloors));keys(c.floors,Object.keys(pythonFloors));const logs=[];
	for(const [floor,version] of Object.entries(pythonFloors))
	{
		const trials=c.floors[floor];assert.deepEqual(trials.map(t=>t.pass),passes);assert.equal(c.tools[floor].version,version);assert.match(c.tools[floor].binary,/^[a-f0-9]{64}$/u);
		for(const t of trials)
		{
			const k=floor+"-"+t.pass,tap=taps[k];assert.equal(sha256(tap),t.tap);checkCorpusTap(tap,immediatePythonTitle);logs.push("Starting independent CPython cursor build "+k);
			keys(t.facts,routes);keys(t.installs,routes);
			for(const r of routes)
			{
				const p=t.facts[r],x=t.installs[r];assert.ok(tap.includes("# "+r+" receipt "+p.receipt));checkImmediateObservation(x,p,version);
				logs.push(k+"/"+r+" installed, pulled and relocated immediate cursors "+hash(x));
			}
			assert.notEqual(t.facts.ordinary.tree,t.facts.reviewed.tree);assert.notEqual(t.facts.ordinary.receipt,t.facts.reviewed.receipt);
			assert.equal(t.facts.ordinary.review,t.facts.reviewed.review);assert.deepEqual(t.facts.ordinary.packs.runtime,t.facts.reviewed.packs.runtime);
		}
		assert.deepEqual(trials[0].facts,trials[1].facts);assert.deepEqual(trials[0].installs,trials[1].installs);
	}
	assert.notEqual(c.tools["311"].binary,c.tools["312"].binary);
	const digest=hash(c);logs.push("Verified exact CPython immediate iterator packages "+digest);
	assert.deepEqual(events.filter(s=>/^Starting independent CPython cursor build |^31[12]-(?:first|second)\/(?:ordinary|reviewed) installed, pulled and relocated immediate cursors |^Verified exact CPython immediate iterator packages /u.test(s)),logs);return digest;
}

/** @file Require both original Rust terminals, all four shipped crates and both author routes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {objectWorkerPositions} from "./candidate-object-worker-positions.mjs";
import {rustWorkerVerifier} from "./candidate-rust-worker-replay.mjs";
import {rustWorkerClientHash,rustWorkerRoutes,rustWorkerTrial} from "./candidate-rust-worker-trials.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Add Rust positions once, only after reconstructing the build comparison.
 *
 * @param exact - Candidate inventory cells already qualified.
 * @param ledger - Immutable release evidence pins.
 * @param read - Original compact evidence reader.
 */
export function addRustWorkerCells(exact,ledger,read)
{
	const p=ledger.rustWorkers;if(!p)return 0;assert.equal(ledger.candidate,corpusCandidate);
	const name="rust-workers",raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.receipt);
	for(const n of [p.run,p.job,p.upload,p.voComment,p.bytes])assert.ok(Number.isSafeInteger(n)&&n>0);
	assert.ok(p.bytes<=112*2**20);digest(p.zip);digest(p.log);digest(p.comparison);assert.equal(r.log,p.log);assert.equal(r.comparison,p.comparison);
	assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.verifier,r.client],["replayed-installed-rust-workers",1,corpusCandidate,rustWorkerVerifier,rustWorkerClientHash]);
	assert.deepEqual(r.hosted,{run: p.run,job: p.job,attempt: 1,artifact: p.upload,bytes: p.bytes,zip: "sha256:"+p.zip});
	assert.equal(sha256(Object.keys(r.inputs).sort().map(k=>k+"\0"+r.inputs[k]+"\n").join("")),"df176ff3f777cd343b6a6d1db2d3570c8175cdc6d6ae443b65e266f6db2e2f5a");
	assert.deepEqual(r.passes.map(({trial,tap})=>({trial,tap})),p.builds);
	const crates=reconcileRustWorkerTrials(r);
	const c={schemaVersion: 1,scope: "installed-rust-worker-crates",candidate: corpusCandidate,verifier: rustWorkerVerifier,inputs: r.inputs,tools: r.tools,client: rustWorkerClientHash,builds: r.passes.map(s=>s.semantic),crates};
	assert.equal(hash(c),r.comparison);
	const keys=objectWorkerPositions("rust");for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
/**
 * Recompute both original installed-client trials, package identities and compiler observations.
 *
 * @param r - Recorded package and application evidence for Rust worker positions.
 */
export function reconcileRustWorkerTrials(r)
{
	assert.deepEqual(Object.keys(r.tools).sort(),["cargo","rustc"]);for(const [k,v] of Object.entries(r.tools))
	{assert.ok(v.version.startsWith(k+" 1.90.0 "));digest(v.sha256);}
	const s=r.semantic,crates={};
	for(const route of rustWorkerRoutes)
	{
		const release=s.releases[route];assert.equal(release.api.signatures,"158ae5064a89a94d5db10ce577c04b0263be21df60988c07d0494c40d5571cb0");
		assert.deepEqual(release.api.handoff,["host:meter.Box","host:meter.Dial"]);digest(release.api.library);
		const component=route==="peer"?"peer":"workshop",runtime="lean-bridge-task-runtime-1.0.0-r"+release.support;
		for(const [a,n] of [[release.component,component+"-1.0.0"],[release.runtime,runtime]])
		{
			assert.equal(a.path,"archives/"+n+".crate");assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);digest(a.sha256);
			const key=a.sha256+".crate",v={name: n+".crate",bytes: a.bytes};if(crates[key])assert.deepEqual(crates[key],v);crates[key]=v;
		}
		assert.equal(Object.keys(release.libraries).length,3);Object.values(release.libraries).forEach(digest);
	}
	const {ordinary,reviewed,peer}=s.releases;
	for(const other of [reviewed,peer])assert.deepEqual(other.runtime,ordinary.runtime);
	assert.equal(reviewed.reviewed,ordinary.publicIr);assert.equal(ordinary.reviewed,null);assert.equal(peer.reviewed,null);
	assert.equal(reviewed.binding,ordinary.binding);assert.notEqual(peer.binding,ordinary.binding);
	assert.equal(new Set(rustWorkerRoutes.map(k=>s.releases[k].source)).size,3);
	assert.equal(Object.keys(crates).length,4);assert.deepEqual(crates,r.crates);assert.equal(r.passes.length,2);
	for(const pass of r.passes)
	{
		const tap=Buffer.from(pass.terminal);assert.ok(tap.length>0&&tap.length<128*1024);assert.equal(sha256(tap),pass.tap);
		assert.deepEqual(Object.keys(pass.binaries).sort(),["ordinary","reviewed"]);
		const clients=Object.fromEntries(Object.entries(pass.binaries).map(([k,binary])=>[k,{binary,evidence: s.observations[k]}]));
		const trial={releases: s.releases,original: s.original,clients};
		assert.equal(hash(trial),pass.trial);assert.equal(hash(s),pass.semantic);
		assert.deepEqual(rustWorkerTrial(trial,tap,r.inputs),s);
	}
	return crates;
}

/** @file Admit only the two synchronous iterator signature cells from the CPAN replay. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkManagedDialsProtocols,dialsRoutes,perlDialsReviewSha} from "./candidate-dials.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkCursorBehavior,perlCursorTrees} from "./candidate-perl-immediate.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";

const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const name="perl-immediate",receipt="09b44c8d84c0e2ebf5d20a2082b77881ee3f072b29a6e9045d4433c22ae4c7b6";
const verification={run: 48446891892,job: 148812771634,attempt: 1,verifier: "82d440edc84fe35a738ae1b6340d56c11238dcf3",upload: 16355631128,bytes: 15454,digest: "sha256:adb33b16d276da41c1eb37a809d83fa9bd59ecb8637f8e4dc8fd4fb9d596cf9e",log: "cf9d161b8347f8a35213ac4698390c7cf2755e131c109e71f7393303e3d6f421"};
/**
 * Check installed behavior and both ordered sets of hashed witness events.
 *
 * @param r - Authenticated receipt from the independent reinstall job.
 */
export function perlCursorKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.run,r.job],[1,"installed-cpan-synchronous-cursors",corpusCandidate,"86823e1173bfff7eba13e03d669c57101abaa6e8",48444268342,148803659754]);
	assert.equal(r.log,"18680a5ada22600e373b847f5c57b4ce2a96e249bd6f99cd9bb6b5e9bceb0534");
	assert.equal(r.comparison,"b9a5d8d55a252dd827db5e046bb02ec207426b8f9c299cc90c1787e4c7cd71b2");
	assert.equal(hash(r.uploads),"3b8d43eed06921f5bf9271921610dacb4689e0ea13722a7c62beaa30e1923d8c");
	assert.equal(hash(r.sourceFiles),"12553d35d6794c527c8db4e3438d85dedc34d55b6c1b92ee1e5e0eb587e14bd4");
	assert.deepEqual(r.tools.producer,r.tools.replay);assert.deepEqual(Object.keys(r.tools.replay).sort(),perlProofConfigs);
	assert.equal(new Set(Object.values(r.tools.replay)).size,4);Object.values(r.tools.replay).forEach(hex);
	assert.deepEqual(Object.keys(r.facts).sort(),dialsRoutes);
	const [ordinary,reviewed]=dialsRoutes.map(route=>r.facts[route]);
	assert.deepEqual(ordinary.packs.Runtime,reviewed.packs.Runtime);assert.notEqual(ordinary.packs.Dials.archive,reviewed.packs.Dials.archive);assert.notEqual(ordinary.receipt,reviewed.receipt);
	for(const route of dialsRoutes)
	{
		const f=r.facts[route];assert.deepEqual([f.tree,f.ir],[perlCursorTrees[route],perlDialsReviewSha]);checkManagedDialsProtocols(f.sites);
		for(const role of ["Dials","Runtime"])
		{
			const p=f.packs[role];assert.equal(p.module,"LeanBridge::"+role);assert.equal(p.archive,p.artifact.sha256);
			assert.equal(p.runtime,f.packs.Runtime.runtime);assert.equal(p.variants.length,4);[p.archive,p.runtime,p.manifest,f.receipt,f.elaboration,f.binding].forEach(hex);
		}
	}
	assert.deepEqual(r.behavior.modes,{fork: "fork passed\n",iterate: "iterate passed\n",shutdown: "shutdown passed\n"});checkCursorBehavior(r.behavior.observation);
	const expected=["first","second"].flatMap(pass=>dialsRoutes.flatMap(route=>perlProofConfigs.flatMap(abi=>perlProofModes.map(mode=>[pass,route,abi,mode].join("/")))));
	assert.deepEqual(r.installs.map(x=>x.loc),expected);
	for(const x of r.installs)
	{
		const [,route,abi,mode]=x.loc.split("/");[x.original,x.fresh].forEach(hex);assert.equal(x.behavior,hash(r.behavior));
		for(const pair of [x.traces,x.files,x.loaded])
		{assert.equal(pair.length,2);pair.forEach(hex);}
		assert.equal(x.traces[0],x.traces[1]);assert.equal(x.loaded[0],x.loaded[1]);
		assert.equal(x.roles.length,2);assert.deepEqual(x.roles[0],x.roles[1]);assert.deepEqual(Object.keys(x.roles[0]).sort(),["Dials","Runtime"]);
		for(const [role,e] of Object.entries(x.roles[0]))
		{
			const p=r.facts[route].packs[role];assert.equal(e.archive,p.archive);[e.xs,e.trace,e.receipt].forEach(hex);
			assert.equal(e.operation,mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
			if(mode==="prebuilt-only")assert.equal(e.xs,p.variants.find(v=>v.abi.api_version===abi.split(".")[1]&&v.abi.useithreads===(abi.endsWith("-threaded")?"define":""))?.sha256);
		}
	}
	const events=r.installs.map(x=>x.loc+" independently reinstalled CPAN cursors "+hash(x));
	events.push("Verified independent CPAN cursor receipt "+hash(r));
	assert.equal(hash(events),"fdcc0e690d11bf45ff35a7bf612de57e0a714a83e9aee0261db16bb4eafdf04f");
	return dialsRoutes.map(route=>"perl/iterator/"+route+"/signature");
}

/**
 * Atomically add only the positions admitted by this specific archived, independently verified receipt.
 *
 * @param exact - Candidate positions accepted so far.
 * @param ledger - Exact-archive ledger for this frozen candidate.
 * @param read - Load a committed receipt by name.
 */
export function addPerlCursorCells(exact,ledger,read)
{
	const pin=ledger.perlImmediate;if(!pin)return 0;
	assert.deepEqual(pin,{sha256: receipt,verification,voComment: 6381});assert.equal(ledger.candidate,corpusCandidate);
	const bytes=read(name),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),receipt);
	const keys=perlCursorKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}

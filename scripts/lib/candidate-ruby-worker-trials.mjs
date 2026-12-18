/** @file Independently compare candidate Ruby worker packages, installed observations and original TAP. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkRubyWorkerBuilds} from "./repaired-ruby-worker-builds.mjs";
import {checkRubyWorkerObservations,checkRubyWorkerSources,checkRubyWorkerTap,rubyWorkerRoutes} from "./candidate-ruby-worker-evidence.mjs";

export const rubyWorkerIds={run: 48210061491,job: 147983697436};
export const rubyWorkerSpec={
	group: "ruby"
	, verifier: "eef591948e23cc6220d6d6db7c3907326b746806"
	, workflow: "candidate-ruby-workers.yml"
	, tag: "ci/vo1224-ruby-workers/"
	, title: "Two clean Ruby worker builds with relocated gem callers"
	, start: "building and installing independent ordinary, reviewed and peer gems"
	, finish: "Verified two fresh Ruby worker trials: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Verify both revisions and prepare Ruby and Lean"
		, "Rebuild and exercise both installed gem pairs twice"
		, ...rubyWorkerRoutes.map(r=>"Retain "+r+" gem and binding")
		, "Retain both installed observations"
	]
	, uploads: Object.fromEntries([...rubyWorkerRoutes,"observations"].map(r=>[r,["ruby-workers-"+r+"-",r==="observations"?4:96]]))
};
const json=async p=>{const raw=await readFile(p),value=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(value));return value;};
const hash=o=>sha256(canonicalJson(o));
/**
 * Verify two sets of retained measurements against the actual deployed archives, source fingerprints and hosted log.
 *
 * @param dir - Original observations ZIP root.
 * @param origin - Authenticated GitHub identities and trial digests.
 * @param releases - Receipt data computed from the three original gems.
 * @param read - Read candidate input bytes by repository path.
 * @param opts - Product and verifier revisions for a repaired Ruby worker replay.
 */
export async function replayRubyWorkerTrials(dir,origin,releases,read,opts={})
{
	const entries=async(path,list)=>assert.deepEqual((await readdir(path)).sort(),list.sort());
	await entries(dir,["comparison.json","first","second"]);
	const c=await json(join(dir,"comparison.json")),inputs=await checkRubyWorkerSources(read);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,opts.product??corpusCandidate,opts.verifier??rubyWorkerSpec.verifier,inputs]);
	assert.equal(hash(c),origin.comparison);assert.deepEqual(c.trials.map(hash),origin.builds);
	assert.equal(c.trials.length,2);assert.deepEqual(c.trials[0],c.trials[1]);
	const passes=[];
	for(const [i,p] of ["first","second"].entries())
	{
		const base=join(dir,p),trial=c.trials[i];assert.deepEqual(trial.releases,releases);
		const names=["run.tap","positions.tap",...rubyWorkerRoutes.map(r=>r+"-receipt.json")];
		for(const r of ["ordinary","reviewed"]) names.push(r+".json",r+".error-policy.json");
		await entries(base,names);
		for(const route of rubyWorkerRoutes)
		{
			const raw=await readFile(join(base,route+"-receipt.json"));
			assert.equal(sha256(raw),releases[route].receiptSha256);
		}
		const buildTap=await readFile(join(base,"run.tap")),posTap=await readFile(join(base,"positions.tap"));
		checkRubyWorkerTap(buildTap,"build",releases);checkRubyWorkerTap(posTap,"positions",releases);
		const observations={};
		for(const route of ["ordinary","reviewed"])
		{
			const positions=await json(join(base,route+".json")),errors=await json(join(base,route+".error-policy.json"));
			checkRubyWorkerObservations(route,releases,positions,errors,inputs);
			observations[route]={positions,errors};
		}
		assert.deepEqual(trial,{releases,observations});
		passes.push({buildTap: sha256(buildTap),positionsTap: sha256(posTap),trial: hash(trial),...opts.product?{buildTerminal: buildTap.toString(),positionTerminal: posTap.toString()}:{}});
	}
	assert.notEqual(passes[0].buildTap,passes[1].buildTap);assert.notEqual(passes[0].positionsTap,passes[1].positionsTap);
	if(opts.product)
	{checkRubyWorkerBuilds(c.captures,releases);assert.deepEqual(origin.captures,Object.fromEntries(c.captures.map(p=>[p.pass,hash(p.builds)])));}
	return {inputs,observations: c.trials[0].observations,passes,...opts.product?{captures: c.captures}:{}};
}

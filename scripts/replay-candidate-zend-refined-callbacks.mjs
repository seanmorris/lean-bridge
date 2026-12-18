/** @file Verify the immutable producer, then independently reinstall the original public applications in twelve contexts. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkTrialBatches,fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {directFinRoutes as routes} from "./lib/candidate-direct-fin.mjs";
import {zendCallbackInputs,zendCallbackPins} from "./lib/candidate-zend-refined-callbacks.mjs";
import {callbackToolLog,replayZendCallbackRoute} from "./lib/candidate-zend-callback-replay.mjs";

const verifier="f105eb0d5f371139831e698bd848b0849efc02b4",ids={run: 48424254401,job: 148733475777};
const suites=["fin","subtype"],hash=x=>sha256(canonicalJson(x));
const spec={
	verifier
	, groups: routes
	, workflow: "candidate-zend-signatures.yml"
	, tag: "ci/vo1224-zend-refined-callbacks/"
	, title: "Install wasm32 PHP signature releases in Node and Chromium"
	, batches: Object.fromEntries(suites.map(s=>[s,{start: "clean Zend callback "+s+" build and installed directional refinement callers",finish: "Verified Zend callback "+s+" directional refinement routes: "}]))
	, steps: [
		"Check out verifier"
		, "Check out the immutable candidate"
		, "Check frozen signature inputs and install build prerequisites"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"
		, "Verify that the shared PHP-Wasm runtime is ready"
		, ...suites.flatMap(s=>["Build and install both "+s+" callback author routes",...routes.map(r=>"Retain "+s+" callback "+r+" handoffs and both sets of installed callers")])]
	, uploads: Object.fromEntries(suites.flatMap(s=>routes.map(r=>[s+"/"+r,["zend-callback-"+s+"-"+r+"-",192]])))};
const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&!rest.length);
const cwd=await realpath(checkout),output=resolve(dest);
assert.equal(cwd,await realpath(process.cwd()));assert.match(process.env.GITHUB_SHA??"",/^[a-f0-9]{40}$/u);
const measured={};
const origin=fetchCandidateTrialOrigin({...spec,
	/**
	 * Verify the recorded callback tool versions and both author batches.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		for(const [i,suite] of suites.entries())measured[suite]=callbackToolLog(events,routes[0]+"/first: "+spec.batches[suite].start,i?spec.batches[suites[i-1]].finish:null);
		return checkTrialBatches(events,routes,spec.batches);}
},ids);
origin.tools=measured;await mkdir(output);
for(const suite of suites)
{
	const inputs=await zendCallbackInputs(cwd,suite),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");
	const results={},groups={},fresh=[],uploads={};
	for(const route of routes)
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-zend-callback-authors-"));
		try
		{const author=join(scratch,"project");await inputs.configure(author,route);assert.equal((await inspectLeanProject(author)).sourceTreeSha256,zendCallbackPins[suite].trees[route]);}
		finally
		{await rm(scratch,{recursive: true});}
		const upload=origin.uploads[suite+"/"+route];
		const v=await withBoundedCandidateArchive(upload,null,192,async root=>{
			// Only the archive fetch needs GitHub access. The consumer also launches Chromium as a child.
			const token=process.env.GH_TOKEN;delete process.env.GH_TOKEN;
			try
{return await replayZendCallbackRoute(root,suite,route,verifier,origin,inputs,output);}
			finally
{if(token!==undefined)process.env.GH_TOKEN=token;}
		});
		groups[route]=hash(v.group);fresh.push(...v.fresh);uploads[route]={id: upload.id,bytes: upload.size_in_bytes,digest: upload.digest};
		results[route]={group: v.group,packages: v.records.first.packages,trials: {first: v.records.first.trial,second: v.records.second.trial}};
	}
	assert.equal(hash(groups),origin.comparison[suite]);assert.notEqual(results[routes[0]].trials.first.release.receipt,results[routes[1]].trials.first.release.receipt);
	assert.equal(fresh.length,8);assert.equal(new Set(fresh.map(r=>r.file)).size,8);
	const result={
		schemaVersion: 1
		, scope: "fresh-installed-php-wasm-refined-callbacks"
		, candidate: corpusCandidate
		, suite
		, verifier
		, freshVerifier: process.env.GITHUB_SHA
		, routes: results
		, fresh
		, hosted: {...origin.hosted,uploads,tools: measured[suite]}
		, comparison: origin.comparison[suite]
		, log: origin.log};
	await writeFile(join(output,suite+".json"),canonicalJson(result),{flag: "wx"});
	console.log(suite+": independently reinstalled all eight original/boundary clients across both clean builds of both routes: "+hash(result));
}

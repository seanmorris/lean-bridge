/** @file Match new five-host record installs with the same packages, public results and recovery phases from CI. */
import assert from "node:assert/strict";
import {isAbsolute} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dependentBrowsers} from "./candidate-dependent-contract.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
const hash=v=>sha256(canonicalJson(v));
const remap=(bundle,versions)=>{
	const copy=JSON.parse(canonicalJson(bundle)),seen={};
	for(const profile of ["node-javascript","node-typescript"])
	{
		const p=copy.profiles[profile];assert.match(p.node,/^v22\.\d+\.\d+$/u);seen.node??=p.node;assert.equal(seen.node,p.node);
		if(versions)p.node=versions.node;
	}
	for(const name of dependentBrowsers)
	{
		const p=copy.profiles[name];assert.deepEqual(p.browser.requestedEngines,["chromium","firefox","webkit"]);
		for(const {engine,observation} of [...p.browser.executions,...p.phases])
		{
			assert.ok(p.browser.requestedEngines.includes(engine));assert.match(observation.hostVersion,/^\d+(?:\.\d+)+$/u);
			seen[engine]??=observation.hostVersion;assert.equal(seen[engine],observation.hostVersion);
			if(versions)observation.hostVersion=versions[engine];
		}
	}
	assert.deepEqual(Object.keys(seen).sort(),["chromium","firefox","node","webkit"]);return {copy,seen};
};
/**
 * Node and browser patch versions are recorded separately; all other bytes and observations must match.
 *
 * @param hosted - Authenticated five-host CI observations.
 * @param local - Results of installing and running the original public programs independently.
 */
export function compareRecordClients(hosted,local)
{
	const {seen}=remap(hosted),v=remap(local,seen);assert.deepEqual(v.copy,hosted);
	return {hosted: hash(hosted),local: hash(local),versions: v.seen};
}
/**
 * Check the compact digest without trusting claims about which phases ran.
 *
 * @param hosted - Complete host-provenance and lifecycle observations in the archived suite report.
 * @param trace - Compact fingerprint of the independent run.
 */
export function checkRecordClientTrace(hosted,trace)
{
	assert.deepEqual(trace,compareRecordClients(hosted,remap(hosted,trace.versions).copy));
}
/**
 * Run all five named installs again and retain their fingerprint for this author route.
 *
 * @param options - Same stock install and original application arguments as the hosted consumer.
 * @param row - Authenticated record for this route in the uploaded package.
 * @param output - Separate collection of local evidence, never the original observation.
 * @param productRoot - Clean checkout supplying the original application files and build tool.
 */
export async function reinstallRecordClients(options,row,output,productRoot)
{
	assert.ok(isAbsolute(productRoot)&&!Object.hasOwn(output,row.route));
	const {installedBrowserCorpus}=await import("../../tests/helpers/type-corpus-browser.mjs");
	const browserRun=opts=>installedBrowserCorpus({...opts,fixtureRepository: productRoot});
	const local=await runDependentConsumers({...options,browserRun});
	output[row.route]=compareRecordClients(row.clients,local);return row.clients;
}

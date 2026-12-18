/** @file Independently reconcile the source-free Node calls, npm dependency graphs and retained browser observations. */
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {dependentBrowsers,checkDependentBrowserRun,checkDependentBrowserResult} from "./candidate-dependent-contract.mjs";
import {checkFinBrowserResult} from "./candidate-npm-fin-callbacks.mjs";
import {checkSpecializedBrowserResult} from "./candidate-specialization.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
import {installSuccessorNpmByName} from "./successor-npm-name-install.mjs";

/**
 * Validate every realm and recovery phase; a green JS caller alone cannot stand for a browser call.
 *
 * @param options - Independently inspected original handoff, product helpers, lockfile and suite.
 * @param hosted - Original hosted downstream records, authenticated by the Actions upload.
 */
export async function replayNamedSignatureConsumers(options,hosted)
{
	const {load,handoff,scratch,facts,route,fin,specialized,contractSuite,lock}=options;
	assert.ok(lock&&hosted&&typeof hosted==="object");
	const local=await runDependentConsumers({...options,nodeOnly: true});
	const {profiles,...identity}=hosted;
	const {profiles: downstream,...localIdentity}=local;
	assert.deepEqual(localIdentity,identity);
	assert.deepEqual(Object.keys(profiles).sort(),["node-javascript","node-typescript",...dependentBrowsers].sort());
	for(const [profile,observed] of Object.entries(downstream))
	{
		assert.equal(observed.node,process.version);
		assert.match(profiles[profile].node,/^v22\.\d+\.\d+$/u);
		assert.deepEqual({...observed,node: profiles[profile].node},profiles[profile]);
	}
	const js=downstream["node-javascript"],graph=js.resolved,[pkg]=Object.keys(graph.direct);
	assert.deepEqual(graph.direct,{[pkg]: "1.0.0"});
	assert.deepEqual(downstream["node-typescript"].resolved,graph);
	const {browserFrameworkArchives}=await load("tests/helpers/type-corpus-browser.mjs");
	const base=join(scratch,"react-feed"),app=join(scratch,"react-app");
	const framework=await browserFrameworkArchives(base);await mkdir(app);
	const react=await installSuccessorNpmByName(app,handoff,pkg,{base,framework,lock});
	for(const profile of dependentBrowsers)
	{
		const h=profiles[profile],isReact=profile==="browser-react";
		assert.deepEqual(h.resolved,isReact?react:graph);
		assert.deepEqual(h.browser.framework,isReact?framework:[]);
		const check=contractSuite?(o,p)=>{
			assert.match(o.hostVersion,/^\d+\.\d+/u);
			assert.deepEqual(o,{schemaVersion: 1,profile: p,module: pkg,realm: p==="browser-worker"?"dedicated-worker":"window",results: js.observation,hostVersion: o.hostVersion});
		}:fin?checkFinBrowserResult:specialized?(o,p)=>checkSpecializedBrowserResult(o,p,route==="ordinary-source"?"ordinary":"reviewed"):checkDependentBrowserResult;
		checkDependentBrowserRun(profile,h,facts,check);
	}
	return hosted;
}

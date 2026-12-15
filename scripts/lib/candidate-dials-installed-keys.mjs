/** @file Count an iterator signature only after authenticating its own two builds and independent reinstallation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsRoutes,checkDialsProtocols,checkManagedDialsProtocols} from "./candidate-dials.mjs";
const hash=x=>sha256(canonicalJson(x)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Select the Dials positions supported by the installed application.
 *
 * @param r - Installation evidence for the selected release.
 * @param policy - Conditions under which the installation qualifies.
 */
export function dialsInstalledKeys(r,policy)
{
	const {producer,scope,trees,original,builds,sources,inspect,profile}=policy;
	const jvm=profile==="maven",managed=jvm||profile==="dotnet",profiles=jvm?["java","kotlin"]:[profile];
	const ir=managed?"d033d80af9149e237ea5101b533977acf79cd3c86643d821f8753968ccdc8af1":"b26cf57c3b128a499fc8fa091faa4f62a968110882f133f861ad06e1609ca40e";
	const {verifier,run,job}=producer,{hosted}=r;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,hosted.run,hosted.job,hosted.attempt],[1,scope,corpusCandidate,verifier,run,job,1]);
	for(const v of [r.routes,r.reinstalled,hosted.uploads])assert.deepEqual(Object.keys(v).sort(),dialsRoutes);
	const groups={},components=new Set(),providers=new Set(),receipts=new Set();
	hex(r.log);
	for(const [i,route] of dialsRoutes.entries())
	{
		const {group: g,trials}=r.routes[route],a=hosted.uploads[route];
		assert.equal(a.id,original[i]);assert.ok(a.bytes>0&&a.bytes<=192*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.equal(hash(g.sources),sources);assert.equal(trials.length,2);
		const pair=[];
		for(const [j,t] of trials.entries())
		{
			const s=t.semantic;assert.deepEqual([t.candidate,t.verifier,t.route,t.pass,t.sources],[corpusCandidate,verifier,route,["first","second"][j],g.sources]);
			assert.deepEqual([s.tree,s.ir],[trees[i],ir]);(managed?checkManagedDialsProtocols:checkDialsProtocols)(s.sites);
			assert.equal(hash(s),builds[i]);hex(s.receipt);hex(s.elaboration);receipts.add(s.receipt);
			const observed=inspect(s,r.reinstalled[route],i);
			components.add(observed.component);providers.add(observed.runtime);
			assert.deepEqual(r.reinstalled[route],s.install);pair.push({original: hash(t),semantic: hash(s)});
		}
		assert.notEqual(pair[0].original,pair[1].original);assert.deepEqual(g,{candidate: corpusCandidate,verifier,route,trials: pair,sources: g.sources});groups[route]=hash(g);
	}
	assert.deepEqual([receipts.size,components.size,providers.size],[2,2,1]);assert.equal(hash(groups),r.comparison);
	return dialsRoutes.flatMap(route=>profiles.map(p=>p+"/iterator/"+route+"/signature"));
}

/** @file Join cold compiler captures to a second runner's stock NuGet restores for synchronous iterators. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {clrImmediateKeys} from "./candidate-clr-immediate-cells.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {clrDialsInputs} from "./candidate-clr-immediate-install.mjs";
import {dialsRoutes} from "./candidate-dials.mjs";

const hash=x=>sha256(canonicalJson(x));

/**
 * Compare the new installer and both moved applications with the accepted original callers.
 *
 * @param old - Earlier independent replay, used to check the caller behavior, not to supply credit.
 * @param evidence - Authenticated producer and independent reinstaller.
 * @param occupied - Previously credited positions.
 */
export function repairedClrIteratorKeys(old,evidence,occupied)
{
	const ids=clrImmediateKeys(old),{result: r,replay}=evidence;
	assert.deepEqual([replay.run,replay.job,replay.attempt,replay.verifier,replay.upload.id],[
		49194213346,151336247535,1,"648df7fbb6b74b96fa3c5ec7ebce1041f678cebb"
		, 16709586732
	]);
	assert.equal(replay.receipt,hash(r));
	assert.deepEqual([r.candidate,r.scope,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[
		workshopPackageProduct,old.scope,"d84f4241b6b04b4ba3653485ebce33f13a347dec"
		, 49193651278,151334438597,1
	]);
	const roots=new Set(),groups={};
	assert.deepEqual(Object.keys(r.routes).sort(),dialsRoutes);assert.deepEqual(Object.keys(r.reinstalled).sort(),dialsRoutes);
	for(const [i,route] of dialsRoutes.entries())
	{
		const {group,trials}=r.routes[route];assert.equal(r.hosted.uploads[route].id,[16709313892,16710100214][i]);
		assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assertRepairedDialsSources(group.sources,clrDialsInputs);
		const records=[];
		for(const [j,t] of trials.entries())
		{
			const c=t.compiler,s=t.semantic,{relocated,...first}=s.install,control=old.routes[route].trials[j].semantic;
			assert.deepEqual([t.route,t.verifier,t.candidate,t.sources],[route,r.verifier,r.candidate,group.sources]);
			assert.deepEqual({...s,install: first},control);
			assert.deepEqual(relocated,Object.fromEntries(Object.entries(first.observations).map(([k,o])=>[k,o.runs])));
			assert.deepEqual(r.reinstalled[route],s.install);
			assert.deepEqual([c.product,c.route,c.pass,c.tree,c.receipt,c.runtime,c.archives,c.targets,c.cache,c.review],[
				r.candidate,route,t.pass,s.tree,s.receipt,s.package.runtimeIdentity
				, s.package.artifacts,["nuget"],{policy: "off",directory: null}
				, i?s.ir:null
			]);
			for(const id of [c.author,c.output])
			{
				assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id),"reused compiler directory");roots.add(id);
			}
			records.push({original: hash(t),semantic: hash(s)});
		}
		assert.deepEqual(group,{candidate: r.candidate,verifier: r.verifier,route,trials: records,sources: group.sources});
		groups[route]=hash(group);
	}
	assert.equal(hash(groups),r.comparison);
	for(const id of ids)assert.ok(!occupied.has(id),"already counted: "+id);
	return ids;
}

/**
 * Check immutable receipts before considering any position.
 *
 * @param control - Exact earlier evidence bytes.
 * @param installed - Repaired product and independent stock install bytes.
 * @param occupied - Already credited cases.
 */
export function installedRepairedClrIterators(control,installed,occupied)
{
	assert.equal(sha256(control),"b63234c60dc75624c55a3af68e7ce5b2a6a9e4a9534606a0a42811b8c1cf9bf1");
	assert.equal(sha256(installed),"b1c6ac453c4f83e1b16104e865fb7709e1570076464fb09e7fc91804d5fb6a21");
	return repairedClrIteratorKeys(JSON.parse(control),JSON.parse(installed),occupied);
}

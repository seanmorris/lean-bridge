/** @file Join cold compiler captures to a second runner's stock Maven or NuGet iterator restores. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {clrImmediateKeys} from "./candidate-clr-immediate-cells.mjs";
import {jvmImmediateKeys} from "./candidate-jvm-immediate-cells.mjs";
import {jvmDialsInputs} from "./candidate-jvm-immediate-install.mjs";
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
 * @param target - Package ecosystem to check, either Maven or NuGet.
 */
export function repairedManagedIteratorKeys(old,evidence,occupied,target)
{
	assert.ok(["nuget","maven"].includes(target));const jvm=target==="maven";
	const ids=jvm?jvmImmediateKeys(old):clrImmediateKeys(old),{result: r,replay}=evidence;
	assert.deepEqual([replay.run,replay.job,replay.attempt,replay.verifier,replay.upload.id],jvm?[
		49196183862
		, 151342593047
		, 1
		, "378d219e18dfeef0aeeb20eee4035039e9815d20"
		, 16710247969
	]:[
		49194213346,151336247535,1,"648df7fbb6b74b96fa3c5ec7ebce1041f678cebb"
		, 16709586732
	]);
	assert.equal(replay.receipt,hash(r));
	assert.deepEqual([r.candidate,r.scope,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],jvm?[
		workshopPackageProduct
		, old.scope
		, "eac9b9fed7619b1d4544a910d43c401c046c110e"
		, 49195447006
		, 151340191720
		, 1
	]:[
		workshopPackageProduct,old.scope,"d84f4241b6b04b4ba3653485ebce33f13a347dec"
		, 49193651278,151334438597,1
	]);
	const roots=new Set(),groups={};
	assert.deepEqual(Object.keys(r.routes).sort(),dialsRoutes);assert.deepEqual(Object.keys(r.reinstalled).sort(),dialsRoutes);
	for(const [i,route] of dialsRoutes.entries())
	{
		const {group,trials}=r.routes[route];assert.equal(r.hosted.uploads[route].id,(jvm?[16710158627,16710606408]:[16709313892,16710100214])[i]);
		assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assertRepairedDialsSources(group.sources,jvm?jvmDialsInputs:clrDialsInputs);
		const records=[];
		for(const [j,t] of trials.entries())
		{
			const c=t.compiler,s=t.semantic,{relocated,runtimeModules,...first}=s.install,control=old.routes[route].trials[j].semantic;
			assert.deepEqual(runtimeModules,jvm?["java.base@22.0.2"]:undefined);
			assert.deepEqual([t.route,t.verifier,t.candidate,t.sources],[route,r.verifier,r.candidate,group.sources]);
			assert.deepEqual({...s,install: first},control);
			assert.deepEqual(relocated,jvm?first.observations:Object.fromEntries(Object.entries(first.observations).map(([k,o])=>[k,o.runs])));
			assert.deepEqual(r.reinstalled[route],s.install);
			assert.deepEqual([c.product,c.route,c.pass,c.tree,c.receipt,c.runtime,c.archives,c.targets,c.cache,c.review],[
				r.candidate,route,t.pass,s.tree,s.receipt,s.package.runtimeIdentity
				, s.package.artifacts,[target],{policy: "off",directory: null}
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
	return repairedManagedIteratorKeys(JSON.parse(control),JSON.parse(installed),occupied,"nuget");
}

/**
 * Validate the repaired JVM iterator consumers and return their distinct positions.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param installed - Observed deployment of the published package.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedRepairedJvmIterators(control,installed,occupied)
{
	assert.equal(sha256(control),"41cf583a73fb8b2e83cbe90f358836b6f39b29eae2e2948ad2240088259ede1c");
	assert.equal(sha256(installed),"24a88d73d2a00977459e724fd71569750d5a1b3e72ce8baf3208a3e58fcc1dc4");
	return repairedManagedIteratorKeys(JSON.parse(control),JSON.parse(installed),occupied,"maven");
}

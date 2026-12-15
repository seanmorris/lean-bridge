/** @file Bind each uncached dependent-Fin build to the same live-bound SDK exercised by the three public callers. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dependentFinReviewedIr} from "../../tests/helpers/managed-dependent-fin.mjs";
import {liveConfig} from "./successor-dependent-sdks.mjs";
import {liveSdkPositions,verifiedLiveSdkPositions} from "./successor-dependent-sdk-replay.mjs";
const digest=v=>sha256(canonicalJson(v));
/**
 * Authenticate the earlier dependent Fin producer before comparing its replacements.
 */
export async function dependentSdkControl()
{
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/native-dependent-hosted.json",import.meta.url));
	assert.equal(sha256(b),"7b0d056e3cbc85b5cdb377cf645d0fe80c109071a36c8e3b171aade5c27d1218");const r=JSON.parse(b);verifiedLiveSdkPositions(r);return r;
}
/**
 * Check independent builds of both dependent Fin projects against the installed SDKs.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 * @param control - Original installation results used as the comparison baseline.
 */
export function checkDependentBuilds(captures,rows,control)
{
	assert.deepEqual(liveSdkPositions(rows),verifiedLiveSdkPositions(control));
	assert.deepEqual(captures.map(t=>t.route),["ordinary","reviewed"]);const roots=new Set();
	for(const {route,builds} of captures)
	{
		const rr=rows.filter(r=>r.route===route);assert.equal(builds.length,2);
		for(const b of builds)
		{
			assert.deepEqual(b.cache,{policy: "off",directory: null});assert.equal(b.route,route);
			assert.deepEqual([b.config,b.review],[digest(liveConfig),route==="reviewed"?digest(dependentFinReviewedIr()):null]);
			for(const root of [b.author,b.output])
			{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused build root");roots.add(root);}
			assert.deepEqual(b.packages.map(p=>p.profile),rr.map(r=>r.profile));
			for(const [i,r] of rr.entries())
			{
				const old=control.rows.find(v=>v.route===route&&v.profile===r.profile);
				assert.deepEqual([r.binding,r.tree,r.caller,r.checks],[old.binding,old.tree,old.caller,old.checks]);
				assert.deepEqual([b.tree,b.binding,b.runtime,b.receipt],[r.tree,r.binding,r.runtime,r.receipt]);
				assert.deepEqual(b.packages[i],{name: "dependentfin",version: "1.0.0",profile: r.profile,archive: r.archive});
			}
		}
		assert.deepEqual(relocatedBuildFacts(builds[0]),relocatedBuildFacts(builds[1]));
	}
	assert.equal(roots.size,8);return digest(captures);
}

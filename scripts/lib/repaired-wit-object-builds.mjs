/** @file Require fresh compiler roots for Workshop, the meter component, and its real separately authored peer. */
import assert from "node:assert/strict";
import {realpath} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
export const objectTrees={
	exchange: {ordinary: "e969546855aecec1b1275559029917a15a2ad903439503cb8567260642f8836f",reviewed: "9100010811fdc349a573153ca84b32fec17b6404267fdceb33221aaf9256dfb1"}
	, meters: {peer: "00027cde857017c605c239c52509f7cbab78118336303b80da2e567003236002",ordinary: "f46016acb063eca960aa0101075167e1d3ec212f0c24bf451654f9b46204384d",reviewed: "2841215a525c1095e89ac737eac82a6b3f4d33b9b089aed3ae63c19b1ec2de66"}
};
/**
 * Capture the CLI's returned build result and the exact package receipt before the author is removed.
 *
 * @param options - This specific compiler call, its release receipt and its physical input and output paths.
 */
export async function captureWitObjectBuild(options)
{
	const {suite,route,stdout,project,out,row}=options,v=JSON.parse(stdout);
	assert.deepEqual([v.status,v.exitCode,v.project,v.selection.targets,v.cache],["ok",0,project,["wit-wasi"],{policy: "off",directory: null}]);
	assert.deepEqual([v.result.project,v.result.output,v.result.targets],[project,out,["wit-wasi"]]);
	assert.equal(row.tree,objectTrees[suite][route]);
	return {route,tree: row.tree,receipt: row.receipt,archive: row.archive,author: sha256(await realpath(project)),output: sha256(await realpath(out)),cache: v.cache,targets: v.selection.targets};
}
/**
 * Prove the two builds of every selected SDK used different author and output directories and produced the same delivery.
 *
 * @param suite - Select Workshop exchange or meters with its separate peer.
 * @param samples - Both actual sets of build captures.
 * @param rows - Hosted original handoffs, in pass order.
 */
export function checkWitObjectRoots(suite,samples,rows)
{
	assert.ok(Object.hasOwn(objectTrees,suite));const routes=Object.keys(objectTrees[suite]).sort(),roots=new Set();
	assert.equal(samples.length,2);assert.equal(rows.length,2);assert.deepEqual(rows[0],rows[1]);
	for(const [i,pass] of samples.entries())
	{
		assert.deepEqual(Object.keys(pass).sort(),routes);assert.deepEqual(Object.keys(rows[i]).sort(),routes);
		for(const route of routes)
		{
			const c=pass[route],r=rows[i][route];assert.deepEqual([c.route,c.tree,r.tree,c.receipt,c.archive,c.cache,c.targets],[route,objectTrees[suite][route],objectTrees[suite][route],r.receipt,r.archive,{policy: "off",directory: null},["wit-wasi"]]);
			for(const h of [c.receipt,c.archive,c.author,c.output])assert.match(h,/^[a-f0-9]{64}$/u);
			for(const p of [c.author,c.output])
			{assert.ok(!roots.has(p));roots.add(p);}
		}
	}
	return [...roots];
}

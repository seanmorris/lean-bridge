/** @file Tie each repaired recursive SDK to the actual uncached native build and the original public callers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {recursiveRoutes,verifiedRecursiveSdkPositions} from "./successor-recursive-sdk.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const profiles=["c","cpp"];
export const recursiveRepairOrigin={verifier: "ea116832646626b39f2495a3477f175c5a43db99",run: 49023388464,job: 150790099865};
/** Authenticate the predecessor's deployment checks, not its verdict for the repaired product. */
export async function recursiveSdkControl()
{
	const bytes=await readFile(new URL("../../docs/evidence/successor-c601940/native-recursive-sdk-hosted.json",import.meta.url));
	assert.equal(sha256(bytes),"f05c64e19bcbfde5ec790128237cd0c00daf2c4285e91d833abf11b3287d9818");
	const old=JSON.parse(bytes);await verifiedRecursiveSdkPositions(old);return old;
}
/**
 * Check physical author/output identities, build policy and receipt-to-projection bindings for both passes.
 *
 * @param captures - Ordered build calls observed before destroying each author project.
 * @param rows - Independently inspected original archive rows for both language interfaces and author routes.
 */
export function recursiveBuildRoots(captures,rows)
{
	const keys=["first","second"].flatMap(pass=>recursiveRoutes.map(route=>[pass,route]));
	assert.deepEqual(captures.map(c=>[c.pass,c.route]),keys);
	assert.deepEqual(rows.map(r=>[r.path,r.profile]),recursiveRoutes.flatMap(route=>profiles.map(h=>[route,h])));
	const roots=new Set();
	for(const c of captures)
	{
		for(const p of [c.author,c.output])
		{assert.match(p,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(p),"reused build directory");roots.add(p);}
		const both=rows.filter(r=>r.path===c.route);assert.deepEqual(c.cache,{policy: "off",directory: null});assert.deepEqual(c.targets,profiles);
		assert.deepEqual(c.archives,both.map(r=>r.archive.sha256));
		for(const row of both)assert.deepEqual([c.tree,c.receipt,c.binding,c.runtime],[row.tree,row.receipt,row.binding,row.runtime]);
	}
	return sha256(canonicalJson(captures));
}
/**
 * Compare actual installed callers from two producer builds and a separate clean, offline downstream toolchain.
 *
 * @param record - Authenticated repaired build comparison and the independently repeated installations.
 */
export async function repairedRecursiveInstalls(record)
{
	const {scope,product,verifier,rows,roots,captures,rootHash,comparison,hosted,trials,installs,image}=record;
	assert.deepEqual([scope,product,verifier,hosted.run,hosted.job,hosted.attempt],["repaired-stock-recursive-sdk",workshopPackageProduct,recursiveRepairOrigin.verifier,recursiveRepairOrigin.run,recursiveRepairOrigin.job,1]);
	assert.match(image,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.log,/^[a-f0-9]{64}$/u);
	assert.equal(rootHash,recursiveBuildRoots(captures,rows));assert.equal(roots.length,4);assert.equal(new Set(roots).size,4);
	assert.equal(comparison,sha256(canonicalJson({product,verifier,roots,captures,rows,rootHash})));
	const old=await recursiveSdkControl(),positions=[],keys=old.rows.map(r=>r.path+"/"+r.profile).sort();
	assert.deepEqual(Object.keys(trials).sort(),["first","second"]);
	for(const runs of [trials.first,trials.second,installs])assert.deepEqual(Object.keys(runs).sort(),keys);
	for(const [i,row] of rows.entries())
	{
		const control=old.rows[i],key=row.path+"/"+row.profile;
		for(const k of ["path","profile","positions","checks","stdout","caller","header","model","binding","tree","libraries"])assert.deepEqual(row[k],control[k],key+" "+k);
		assert.equal(row.archive.path,control.archive.path);
		assert.deepEqual(Object.keys(row.selected).sort(),row.libraries);
		for(const runs of [trials.first,trials.second,installs])checkValueTrial(runs[key],row,"recursive-native-sdk",row.selected);
		positions.push(...row.positions);
	}
	assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);assert.equal(new Set(positions).size,24);return positions.sort();
}

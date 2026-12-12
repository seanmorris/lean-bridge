/** @file Tie each repaired recursive SDK to the actual uncached native build and the original public callers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {recursiveRoutes,verifiedRecursiveSdkPositions} from "./successor-recursive-sdk.mjs";
const profiles=["c","cpp"];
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

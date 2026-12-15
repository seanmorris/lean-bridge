/** @file Match both uncached C/C++ compiler passes to their exact effect SDKs and original callers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {effectUploads,verifiedEffectPositions} from "./successor-effect-upload.mjs";

const pins={pulse: "c1edc6e1062c3201c0a7a2234162b9494d344bb904e0ccb948c54a365eb39fd0",journal: "c851ea8e0c260aba499c8b9a090343a1e9bade033c95c909dc3047f9fa3071b9"};
const journalConfig="80768ae1ed06e0d010635701b25da2d6b1a1abac3f4595386b2941c57845c7cf";
export const nativeEffectConfig={journal: {c: journalConfig,cpp: journalConfig},pulse: {c: "44b56cbd30cb93cd9927f3a86afc07a68b88646e52877981f7be55ef0ce75a0f",cpp: "6cfcf9c2767049c1f79ef47184b5def09b4ca3a0c642305475e3ed144cf979f6"}};
/**
 * Read the original control for the selected native effect suite.
 *
 * @param suite - Selected application or signature suite.
 */
export async function nativeEffectControl(suite)
{
	assert.ok(Object.hasOwn(pins,suite));const b=await readFile(new URL("../../docs/evidence/successor-c601940/native-"+suite+"-hosted.json",import.meta.url));
	assert.equal(sha256(b),pins[suite]);const r=JSON.parse(b);assert.equal(verifiedEffectPositions(effectUploads[suite],r).length,12);return r;
}
/**
 * Match native effect builds with the recorded trials and original control.
 *
 * @param suite - Selected application or signature suite.
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 * @param old - Original package record for the same author routes.
 */
export function nativeEffectBuilds(suite,captures,rows,old)
{
	const spec=effectUploads[suite].spec;assert.deepEqual(rows,old.rows);assert.equal(captures.length,8);
	const roots=new Set();let i=0;
	for(const pass of ["first","second"])for(const row of rows)
	{
		const c=captures[i++],host=row.profile,route=row.path==="ordinary-source"?"ordinary":"reviewed";
		assert.deepEqual(c,{
			pass
			, host
			, route
			, author: c.author
			, output: c.output
			, tree: row.tree
			, config: nativeEffectConfig[suite][host]
			, review: route==="reviewed"?spec.binding:null
			, profile: "native-"+host+"-"+spec.kind+"-v1"
			, targets: [host]
			, cache: {policy: "off",directory: null}
			, binding: row.binding
			, runtime: row.runtime
			, receipt: row.receipt
			, archive: row.archive});
		for(const p of [c.author,c.output])
		{assert.match(p,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(p));roots.add(p);}
	}
	return sha256(canonicalJson(captures));
}

/** @file Count callback sites, enclosing returns and weighted fields only on their original repaired npm releases. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {namedCallbackPositions} from "./successor-npm-checked-positions.mjs";
import {npmRefinementPositions} from "./repaired-npm-refinement-sites.mjs";
import {compareCheckedDeliveries} from "./repaired-npm-checked-deliveries.mjs";

export const repairedCheckedUploads={
	"callback-checked-record": ["f9ef2eebd0a03e9b8773ec3fea45d881173e188e96aed8e3fe0abae689d0b076",16616943512,6857429,"849d49f156dfa789f49bfceba2381c2bfbbc00049cda37f86d53d1ee5a818b0f"]
	, "callback-subtype": ["47bcbbc38981757d317489a8d95ad68beb5eec101eef3a0cc787ad1f9c517ff8",16618191273,6837363,"caa1ce3d17f1864e7322bb44a5d83d1e0979452ec8c8dde3147844e03710e8de"]
};
/**
 * Match each separately exercised route to its uploaded bytes and shared repaired runtime.
 *
 * @param suite - One original checked-record or scalar callback package.
 * @param bytes - Fresh installed receipt from the repaired job.
 * @param earlier - Earlier installed comparison for exactly this package.
 * @param parent - Repaired npm corpus anchoring the runtime used under both author routes.
 */
export function repairedNpmCheckedCases(suite,bytes,earlier,parent)
{
	assert.ok(Object.hasOwn(repairedCheckedUploads,suite));const [hash,upload,size,zip]=repairedCheckedUploads[suite];
	assert.equal(sha256(bytes),hash);const r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));assert.equal(r.suite,suite);
	assert.deepEqual(r.hosted,{run: 48974004370,job: 150631091536,attempt: 1,conclusion: "success",suiteConclusion: "success",upload,bytes: size,digest: "sha256:"+zip});
	assert.equal(r.log,"cd764656a1bbf6865db86c8abebb5bbe6fe6dce51ed7df2ea3b69f245c90600f");
	assert.deepEqual(r.deliveries,compareCheckedDeliveries(r,earlier,parent));
	const callback=namedCallbackPositions(r,true),extra=npmRefinementPositions(r,true),ids=[...callback,...extra];
	assert.deepEqual([callback.length,extra.length,new Set(ids).size],[suite==="callback-subtype"?20:40,10,ids.length]);return ids.sort();
}

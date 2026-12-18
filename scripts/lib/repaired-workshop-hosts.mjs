/** @file Bind the two Workshops and the independent Peer SDK to their original public caller and loader traces. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {verifiedWorkshopPositions} from "./successor-workshop-upload.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const hostWorkshopConfig={c: {ordinary: "660fbf5dbd055585225876502e7d2556a8ce13858616f721115168407063a92d",peer: "913a8d0de42b45b14c082ddc8a446754039914ff4e8bae0f9636ab7029679c3a",reviewed: "2913204254521f16a5d30ce7896cb770463c360968a7bb38684a2169f3dc73ce"}
	, cpp: {ordinary: "936a912ef4e8845548c72d8cb14c77ff6c404eb6d76656f65565979be603fbdd",peer: "63ad59a800d9ddac4b340082cfd20456ff2c4c283caabb85d6ce3e0e8425b049",reviewed: "602ca7dde454037d3f245c6d8f5c8e8436b2624abd21b2e688f200d8a68896c3"}};
/**
 * Read the original Workshop SDK releases.
 */
export async function originalHostWorkshops()
{
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/workshop-moves-hosted.json",import.meta.url));
	assert.equal(sha256(raw),"5e346e40fcc570244767a6dd955383dece088a73c7d0a039d535ff2d21e468cf");
	const old=JSON.parse(raw);assert.equal((await verifiedWorkshopPositions(old)).length,8);return old;
}
/**
 * Check one independent Workshop build against the original author route.
 *
 * @param old - Original package record for the same author routes.
 * @param pass - First or second isolated build.
 * @param host - Downstream runtime or language.
 * @param route - Selected author route.
 * @param row - Recorded evidence for one author route.
 * @param cap - Build capture for this pass.
 * @param seen - Previously encountered identities used to reject reuse.
 */
export function checkWorkshopBuild(old,pass,host,route,row,cap,seen)
{
	assert.ok(["first","second"].includes(pass));
	const original=old.data.rows.find(v=>v.host===host&&v.route===route);assert.ok(original);assert.deepEqual(row,original);
	assert.deepEqual(cap,{
		pass
		, host
		, route
		, product: workshopPackageProduct
		, root: cap.root
		, author: cap.author
		, output: cap.output
		, targets: [host]
		, cache: {policy: "off",directory: null}
		, tree: row.tree
		, config: hostWorkshopConfig[host][route]
		, review: route==="reviewed"?row.document:null
		, binding: row.binding
		, receipt: row.receipt
		, archive: row.archive.sha256});
	for(const id of [cap.root,cap.author,cap.output])
	{assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!seen.has(id),"Workshop build root reused");seen.add(id);}
}
/**
 * Compare Workshop client behavior across the two installations.
 *
 * @param old - Original package record for the same author routes.
 * @param pair - Release and corresponding application observations.
 */
export function checkWorkshopClient(old,pair)
{
	const {pass,host,route,order,trial,...assets}=pair;
	const prior=old.data.pairs.find(p=>p.pass===pass&&p.host===host&&p.route===route&&p.order.join(",")===order.join(","));
	assert.ok(prior);const {trial: before,...inputs}=prior;assert.deepEqual({pass,host,route,order,...assets},inputs);
	checkValueTrial(trial,pair.row,"two installed Workshop components",pair.selected);
	assert.deepEqual(withoutEvidenceFields(trial,"binaries"),withoutEvidenceFields(before,"binaries"));
}

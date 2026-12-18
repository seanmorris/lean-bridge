/** @file Bind both native host-worker link orders to the earlier SDK pair and its checked object callbacks. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workerPositions} from "./successor-native-worker-sdk.mjs";
import {workerPins} from "./successor-native-worker-project.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const pins={c: "78e1c73a209b6ba209e94e15ed18f654386e5b4537db5566f36dedc6af099a8b",cpp: "606b563cb957a7ad0a7c5dec559a6fa25c3772ffbcba2c7ad0fbc742690ee7d1"};
export const workerConfigDigests={c: {ordinary: "d1ef910cfd595f04326638d405f5d16d94702f5d335f45125aaf1838987ae87c",peer: "4a54e9ed506abf982cbb42cb7c170f26dd935a13349f8acd5977994cc681967b",reviewed: "f6c3d7da73a3fe3c5f988797623d15067b58dd38312c005942dc19fbb7363dc3"}
	, cpp: {ordinary: "a4acca883520b004157b106d268e5e6cac0a4d473843c90af9fc53031ee555b3",peer: "3d009f2e6ef82980bec1f490fb753d86205f81b4b46a6246998527a2a1e60b08",reviewed: "42953d8056ebef73d7f4e7472a0ed1eb9d3d5fb4b1befa8093d07ab6c4f3b66e"}};
const hash=v=>sha256(canonicalJson(v));
/**
 * Read the original native worker evidence for one host.
 *
 * @param h - Downstream host under test.
 */
export async function originalNativeWorker(h)
{
	assert.ok(Object.hasOwn(pins,h));const bytes=await readFile(new URL("../../docs/evidence/successor-c601940/native-host-worker-"+h+"-hosted.json",import.meta.url));
	assert.equal(sha256(bytes),pins[h]);const old=JSON.parse(bytes);assert.deepEqual(workerPositions(old.passes,h),old.positions);return old;
}
/**
 * Compare one isolated native worker rebuild with the original release.
 *
 * @param old - Original package record for the same author routes.
 * @param pass - First or second isolated build.
 * @param entry - Package entry to inspect.
 * @param capture - Recorded compiler invocation and outputs.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkWorkerRebuild(old,pass,entry,capture,roots)
{
	const {root,facts}=entry,{host: h,route}=facts;assert.equal(hash(old),pins[h]);
	assert.deepEqual(facts,old.passes[pass].builds.find(b=>b.facts.route===route).facts);
	assert.deepEqual(capture,{
		product: workshopPackageProduct
		, pass
		, host: h
		, route
		, root
		, author: capture.author
		, output: capture.output
		, cache: {policy: "off",directory: null}
		, targets: [h]
		, config: workerConfigDigests[h][route]
		, review: route==="reviewed"?workerPins[h].review:null
		, tree: facts.tree
		, binding: facts.binding
		, archive: facts.archive.sha256
		, receipt: facts.receipt});
	for(const d of [root,capture.author,capture.output])
	{assert.match(d,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(d),"worker build path reused");roots.add(d);}
}
/**
 * Check agreement between two native worker builds.
 *
 * @param old - Original package record for the same author routes.
 * @param pass - First or second isolated build.
 * @param pair - Independent builds under comparison.
 */
export function checkWorkerPair(old,pass,pair)
{
	assert.equal(hash(old),pins[old.host]);const previous=old.passes[pass].pairs.find(p=>p.route===pair.route&&p.order.join("-")===pair.order.join("-"));assert.ok(previous);
	const {trial,...inputs}=pair,{trial: prior,...pinned}=previous;assert.deepEqual(inputs,pinned);
	for(const k of ["archive","caller","manifest","receipt","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])assert.deepEqual(trial[k],prior[k]);
}

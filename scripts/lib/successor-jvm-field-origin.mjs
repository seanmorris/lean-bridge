/** @file Authenticate the collection and packet log windows of the one successor Maven producer. */
import assert from "node:assert/strict";
import {packetOrigin} from "./candidate-jvm-packet-replay.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {checkTrialBatches} from "./candidate-trial-origin.mjs";

export const successorJvmFieldProducer="4f90847ae0345b644451f1661c297e76c7b19f3f";

/**
 * Collections logs one final comparison rather than individual row digests. Both
 * original builds are independently replayed against that comparison.
 *
 * @param events - Original timestamp-stripped job events.
 */
export function successorJvmFieldOrder(events)
{
	const prefix="jvm-collections checked: ",markers=["collections first started","collections second started"];
	const found=events.filter(e=>e.startsWith(prefix));assert.equal(found.length,1);
	const hash=found[0].slice(prefix.length);assert.match(hash,/^[a-f0-9]{64}$/u);
	const end=events.indexOf(found[0]);
	assert.deepEqual(events.filter(e=>markers.includes(e)||e.startsWith(prefix)),[...markers,found[0]]);
	assert.ok(events.indexOf("packet/first: installed aliases callers")>end);
	const order=checkTrialBatches(events,packetOrigin.groups,packetOrigin.batches);
	return {...order,comparison: {collections: hash,...order.comparison}};
}

export const successorJvmFieldSpec={
	...packetOrigin
	, verifier: successorJvmFieldProducer
	, tag: "ci/vo1224-unified-jvm-fields/"
	, title: "Installed successor Java and Kotlin collection and packet fields"
	, steps: [...packetOrigin.steps,"Preflight the actual successor callers","Execute both clean collections builds","Retain jvm-collections originals"]
	, uploads: {collections: ["candidate-jvm-collections-"+successorNpmProduct+"-",256],...packetOrigin.uploads}
	, checkOrder: successorJvmFieldOrder
};

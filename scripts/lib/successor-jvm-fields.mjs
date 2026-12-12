/** @file Qualify only the collection, alias and variant fields exercised by both installed Maven clients. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {jvmPacketClosure,jvmPacketPositions} from "./candidate-jvm-packet-cells.mjs";
import {jvmCollectionKeys} from "./candidate-jvm-field-cells.mjs";
import {successorJvmFieldProducer} from "./successor-jvm-field-origin.mjs";

export const jvmFieldsDigest="92f6ddb03b7255ec496f6be70323261f4fc8496482e640590d7fc3b520466fd7";
/**
 * Require both exact rebuilt package sets, the relocated dependency closure and the public member observations.
 *
 * @param r - Replayed receipt from the single seven-upload job.
 */
export function successorJvmFieldKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"successor-installed-jvm-collection-and-packet-fields",successorNpmProduct,successorJvmFieldProducer]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[48940267330,150523257933,1]);
	assert.equal(sha256(canonicalJson(r.hosted.uploads)),"6923ea4aedc01efa066be8c40e86df89ad2be021d3bacbd4fbc5c170add3a889");
	assert.equal(r.log,"dbe50aebfee6f806d7542ebb00e394ddb1e3c5878c42f25c6f22be8afc630e95");
	const {collections,...packets}=r.suites,keys=[...jvmCollectionKeys(collections,c=>assert.deepEqual(c.closure,jvmPacketClosure)),...jvmPacketPositions(packets)];
	assert.equal(keys.length,96);assert.equal(new Set(keys).size,keys.length);return keys.sort();
}

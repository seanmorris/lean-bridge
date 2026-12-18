/** @file Bind a downstream-only recovery to the exact package sets independently replayed from the red job. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";

export const portableBaseDigest="6a6085d09268dd68eb30e1b080f863a38cf5ab452dff0c7c1b6bb24f03902b3c";
/**
 * The two producer identities are intentionally different. The repair job cannot substitute
 * its own builds for the package sets that the original Ticket callers installed.
 *
 * @param parent - Independently authenticated original exchange-only receipt.
 * @param verifier - Commit performing only the missing field installations.
 */
export function portableResumeInput(parent,verifier)
{
	assert.equal(sha256(canonicalJson(parent)),portableBaseDigest);
	assert.match(verifier,/^[0-9a-f]{40}$/u);assert.notEqual(verifier,parent.verifier);
	assert.deepEqual([parent.scope,parent.candidate,parent.conclusion],["successor-portable-exchange-without-fields",successorNpmProduct,"failure"]);
	return {scope: "replayed-portable-exchange",candidate: parent.candidate,verifier,parent: portableBaseDigest,producer: parent.verifier,comparison: parent.comparisons.author,packed: parent.packed,vendor: parent.vendor};
}

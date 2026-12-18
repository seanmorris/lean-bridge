/** @file Only the exact completed independent original/repaired receipts qualify the ten directional checked-callback positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlCheckedCases} from "./perl-checked-evidence.mjs";
/**
 * Reject changed raw evidence before reconstructing the actual captures, source contracts and stock installation chains.
 *
 * @param original - Canonical original stock acceptance bytes.
 * @param raw - Canonical repaired compiler and stock acceptance bytes.
 * @param occupied - Positions already counted by other receipts.
 */
export function installedPerlCheckedCases(original,raw,occupied)
{
	assert.equal(sha256(original),"6039bbde5f87eb8df5d33551d37799fbc8d5386fb11d8081b8a0bc6d1a408701");assert.equal(sha256(raw),"a86a591f554df00550f8d3ff1682e8adcc5754a1bd7eceba69038df364977582");const c=JSON.parse(original),r=JSON.parse(raw);assert.equal(original.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return perlCheckedCases(c,r,occupied);
}

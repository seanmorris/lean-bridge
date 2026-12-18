/** @file Credit exactly two host-object fields after checking the complete authenticated compiler and stock-install evidence. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlPairCases} from "./perl-pair-evidence.mjs";
/**
 * Requalify the original bytes and the actual repaired builds and independent stock installations.
 *
 * @param control - Canonical complete original release and consumer receipt.
 * @param raw - Canonical complete repaired compiler and consumer receipt.
 * @param occupied - Previously credited matrix positions.
 */
export function installedPerlPairCases(control,raw,occupied)
{
	assert.equal(sha256(control),"c144450cdbe4cb190146c82181c6a2226d78bfeffef2e0b39bfaa6c8eee5c351");assert.equal(sha256(raw),"6b5742f80ff81ec127c2dd9b4ab48553bcd7a558dab92a5ef968a21ec8426c41");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return perlPairCases(c,r,occupied);
}

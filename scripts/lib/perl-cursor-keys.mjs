/** @file Admit exactly two iterator signatures from complete actual original/repaired compiler and stock-consumer acceptance. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlCursorCases} from "./perl-cursor-evidence.mjs";
/**
 * Require the exact accepted bytes and requalify every complete compiler/archive/install chain before granting coverage.
 *
 * @param control - Canonical full original release and stock-consumer receipt.
 * @param raw - Canonical full repaired compiler and stock-consumer receipt.
 * @param occupied - Already credited matrix positions.
 */
export function installedPerlCursorCases(control,raw,occupied)
{
	assert.equal(sha256(control),"dc32c96cc3becbe4229e6603766607f7fc576d7fbaf24ef33d6c6faba6e7c8bd");assert.equal(sha256(raw),"cbc9cf17ede45ba70ff25701b6be3068aa46d177af6f1d2117edc305f60d7b55");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return perlCursorCases(c,r,occupied);
}

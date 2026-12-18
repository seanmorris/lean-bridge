/** @file Freeze the independently accepted Gauge/Inspector original without granting repaired-release credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rustPairReceiptHash,rustPairAuthority} from "./candidate-rust-pair-verification.mjs";
import {rustPairReceiptKeys} from "./candidate-rust-pair-receipt.mjs";
/** Load and check the complete independently accepted historical receipt. */
export function rustPairOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/rust-pair-fields.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),rustPairReceiptHash);assert.equal(raw.toString(),canonicalJson(r));assert.equal(rustPairReceiptKeys(r,rustPairAuthority).length,2);return r;
}

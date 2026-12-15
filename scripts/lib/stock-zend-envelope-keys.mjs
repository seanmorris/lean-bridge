/** @file Admit precisely two recursive PHP-Wasm field positions from complete compilers and four fresh stock author installations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockEnvelope} from "./stock-zend-envelope-evidence.mjs";
export const stockEnvelopeInstalledReceipt="cb9bb2b85f3caa36375a7ea697198fb99ce50679f48065e25d06d204c762e74a";
/**
 * Require the actual canonical installed receipt before independently requalifying all compiler and execution records.
 *
 * @param raw - Complete genuine original/repaired installed Envelope receipt.
 * @param occupied - Matrix positions already counted by other installed evidence.
 */
export function installedStockZendEnvelopeCases(raw,occupied)
{
	assert.equal(sha256(raw),stockEnvelopeInstalledReceipt);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return checkStockEnvelope(r,occupied);
}

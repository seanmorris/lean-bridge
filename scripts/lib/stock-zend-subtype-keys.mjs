/** @file Admit four direct scalar Subtype positions only after complete original/repaired compiler and fresh installed acceptance. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockScalarSubtype} from "./stock-zend-subtype-evidence.mjs";
export const stockScalarSubtypeReceipt="f8a4867e2ea603d04eae1fcc8a8687bfc78981839003314df4f88d08ef8c14b8";
/**
 * Requalify the pinned real installed record and all compiler captures before admitting its exact four sites.
 *
 * @param raw - Actual canonical original/repaired installed receipt.
 * @param occupied - Matrix positions already admitted by another independent receipt.
 */
export function installedStockScalarSubtypeCases(raw,occupied)
{
	assert.equal(sha256(raw),stockScalarSubtypeReceipt);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return checkStockScalarSubtype(r,occupied);
}

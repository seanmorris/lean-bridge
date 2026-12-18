/** @file Admit precisely four PHP-Wasm resource callback positions from full original/repaired compilers and four fresh source-free public-name installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockTicket} from "./stock-zend-ticket-evidence.mjs";
export const stockTicketInstalledReceipt="1b730cbff8fc3604936634116a9536560f2dcff33b42fc366c6978beb8b4fad8";
/**
 * Require the canonical actual installed receipt before independently checking all complete compiler and raw execution records.
 *
 * @param raw - Complete genuine original/repaired installed Ticket receipt.
 * @param occupied - Positions already admitted by other installed evidence.
 */
export function installedStockZendTicketCases(raw,occupied)
{
	assert.equal(sha256(raw),stockTicketInstalledReceipt);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));return checkStockTicket(r,occupied);
}

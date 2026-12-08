/** @file Admit a Ticket inside a nominal record, not another direct argument, callback or host object. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addFiveIdentityCells} from "./candidate-five-identity-cells.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {fieldOrigin,fieldSuite,fieldParent,checkTicketFieldReceipt} from "./candidate-ticket-field-receipt.mjs";
const upload={id: 16231411518,bytes: 1950,digest: "sha256:2195418811b5a248fc269145e737c4ad31a33f66182ce0ea5ac0290a3f3608da"};
/**
 * Admit both routes only after checking the parent packages and supplementary original upload in full.
 *
 * @param map - Current positions (left unchanged on any failure).
 * @param ledger - Candidate ledger with the parent and supplement separately pinned.
 * @param read - Read named canonical receipt bytes.
 */
export function addTicketFieldCells(map,ledger,read)
{
	const pin=ledger.npmTicketField;if(!pin) return 0;
	assert.equal(addFiveIdentityCells(new Map(),ledger,read,"npm-ticket"),50);assert.deepEqual([pin.parent,ledger.npmTicket.sha256],[fieldParent,fieldParent]);
	const parent=JSON.parse(read("npm-ticket")),raw=read(fieldSuite),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.log],[1,"replayed-npm-ticket-field","7a07a865fa53f4ee54518378750ac4792e3c3803505c7943ade1e6e3e67d3d07"]);
	assert.deepEqual(r.hosted,{run: fieldOrigin.run,job: fieldOrigin.job,attempt: 1,conclusion: "success",upload});assert.deepEqual(pin.upload,upload);
	checkTicketFieldReceipt(r.report,parent,r.local);assert.equal(sha256(canonicalJson(r.report)),"db51696b14653efda2f284dd5875036638001614d179ecf8137e15dabec28eb3");
	const keys=npmContractProfiles.flatMap(p=>["ordinary-source","reviewed-ir"].map(route=>[p,"resource",route,"field"].join("/")));
	assert.equal(new Set(keys).size,10);for(const k of keys) assert.ok(!map.has(k),k);
	for(const k of keys) map.set(k,{evidence: fieldSuite,voComment: pin.voComment});return keys.length;
}

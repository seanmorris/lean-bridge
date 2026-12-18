/** @file An accepted source-free Workshop package plus the separate downstream run qualify task and cancellation only. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addWorkshopObjectCells} from "./candidate-workshop-cells.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkWorkshopDelivery,deliveryName,deliveryOrigin,deliveryHostedReport,deliveryUpload,workshopParent} from "./candidate-workshop-delivery-receipt.mjs";

/**
 * Require the original clean dual builds before accepting the independently relocated clients.
 *
 * @param exact - Already admitted inventory positions.
 * @param ledger - Candidate evidence ledger.
 * @param read - Compact receipt reader.
 */
export function addWorkshopDeliveryCells(exact,ledger,read)
{
	const pin=ledger.workshopDelivery;if(!pin) return 0;
	assert.equal(addWorkshopObjectCells(new Map(),ledger,read),40);assert.deepEqual([pin.parent,ledger.npmWorkshopObjects.sha256],[workshopParent,workshopParent]);
	const parent=JSON.parse(read("npm-workshop-objects")),raw=read(deliveryName),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.log],[1,"replayed-workshop-task-delivery","fc7fc6aab1ca410a4b5b586406d306435f344684ee64493b1c1e03b8d685ccb9"]);
	assert.deepEqual(r.hosted,{run: deliveryOrigin.run,job: deliveryOrigin.job,attempt: 1,conclusion: "success",upload: deliveryUpload});assert.deepEqual(pin.upload,deliveryUpload);
	checkWorkshopDelivery(r.report,parent,r.local);assert.equal(sha256(canonicalJson(r.report)),deliveryHostedReport);
	const keys=[];for(const profile of npmContractProfiles) for(const route of ["ordinary-source","reviewed-ir"]) for(const shape of ["task","cancellation"]) keys.push([profile,shape,route,"signature"].join("/"));
	assert.equal(new Set(keys).size,20);for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: deliveryName,voComment: pin.voComment});return keys.length;
}

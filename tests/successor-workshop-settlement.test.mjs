/** @file A visible completion is not evidence of cancellation unless the pending task, late reply and UI outcomes agree. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {sha256} from "../src/capsule/node.mjs";
import {checkSettlementBrowser,checkSettlementSources} from "../scripts/lib/successor-workshop-settlement.mjs";
import {workshopSettlementPositions} from "../scripts/lib/successor-workshop-settlement-positions.mjs";
import {repairedWorkshopSettlementCases} from "../scripts/lib/workshop-package-repair-observations.mjs";

/**
 * Load a checked-in receipt even when the evidence directory is outside the sparse checkout.
 *
 * @param name - Filename in the repaired Workshop evidence directory.
 */
function receipt(name)
{
	const path="docs/evidence/package-repair-f3376a0/"+name;
	try
	{return readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
	{if(error.code!=="ENOENT")throw error;return execFileSync("git",["show","HEAD:"+path]);}
}

test("the second Workshop job admits only task and cancellation on the parent builds",()=>{
	const parent=receipt("npm-workshop-objects-hosted.json"),raw=receipt("workshop-settlements-hosted.json"),r=JSON.parse(raw);
	const ids=repairedWorkshopSettlementCases(parent,raw);assert.equal(new Set(ids).size,20);
	assert.ok(ids.every(id=>/\/(task|cancellation)\/(ordinary-source|reviewed-ir)\/signature$/u.test(id)));
	assert.throws(()=>repairedWorkshopSettlementCases(raw,parent));assert.throws(()=>repairedWorkshopSettlementCases(parent,Buffer.concat([raw,Buffer.from(" ")])));
	for(const change of [
		v=>{v.report.rows[0].named.browsers.react.relocated.webkit.observations.unmount.updates=1;}
		, v=>{v.local[2].node.node.lateInspections=1;}
		, v=>{v.report.rows.pop();}
		, v=>{v.report.parentHosted.upload++;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>workshopSettlementPositions(JSON.parse(parent),bad.report,bad.local));
	}
});

test("ordinary and reviewed Workshop clients distinguish cancellation, recovery, stale replies and unmount",async()=>{
	await checkSettlementSources();
	const path="docs/evidence/candidate-226b7fe8/workshop-delivery.json";let bytes;
	try
{bytes=readFileSync(new URL("../"+path,import.meta.url));}
	catch(e)
{if(e.code!=="ENOENT")throw e;bytes=execFileSync("git",["show","HEAD:"+path]);}
	assert.equal(sha256(bytes),"368fbd7f19843da7d8d47bf30e2aa0a96f42089354d223af8621e353cfe7783a");
	const {report}=JSON.parse(bytes);for(const row of report.rows)for(const {observations: actual} of Object.values(row.engines))
	{
		checkSettlementBrowser("react",actual);checkSettlementBrowser("plain",{page: actual.page,worker: actual.worker});
		for(const change of [
			v=>{v.worker.cancelledSettlements=2;}
			, v=>{v.page.turnWhilePending=false;}
			, v=>{v.react.recovered=0;}
			, v=>{v.worker.lateInspections=1;}
			, v=>{v.react.completedCancel=true;}
			, v=>{v.unmount.updates=1;}
		]){
			const bad=structuredClone(actual);change(bad);assert.throws(()=>checkSettlementBrowser("react",bad));
		}
		assert.throws(()=>checkSettlementBrowser("plain",actual));
	}
});

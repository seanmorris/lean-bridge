/** @file A visible completion is not evidence of cancellation unless the pending task, late reply and UI outcomes agree. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {sha256} from "../src/capsule/node.mjs";
import {checkSettlementBrowser,checkSettlementSources} from "../scripts/lib/successor-workshop-settlement.mjs";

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

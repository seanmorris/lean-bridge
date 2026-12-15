/** @file Only the successful execution of every guard and original installed transcript qualifies. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkExchangeAudit} from "../scripts/lib/stock-npm-exchange-audit.mjs";

const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/npm-exchange-process-audit.json",import.meta.url));
test("the seven exchange and iterator uploads reproduce the complete installed reports",async()=>{
	assert.equal(sha256(raw),"c9524bba703dde251fb653fa482d6b2d7c271abfe6aa05dda3d97efafa36e14e");
	await checkExchangeAudit(JSON.parse(raw));
});
test("failed threaded attempts, missing controls and duplicate uploads cannot earn acceptance",async()=>{
	for(const change of [
		r=>{r.cursor.hosted.run=r.ticket.hosted.run;}
		, r=>{delete r.ticket.records["field-repair.json"];}
		, r=>{delete r.Gauge.records["browser-control.json"];}
		, r=>{r.Pulls.hosted.upload=r.Gauge.hosted.upload;}
		, r=>{delete r["workshop-io"];}
	]) {
		const r=JSON.parse(raw);change(r);
		await assert.rejects(checkExchangeAudit(r));
	}
});

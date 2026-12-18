/** @file Check complete guarded Shop/Telemetry receipts and reject changes to either executable comparison. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {oracleProcessAudit} from "../scripts/lib/stock-oracle-process-audit.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/oracle-process-audit.json",import.meta.url));
const accepted=JSON.parse(raw);
test("all four guarded oracle receipts reconstruct exactly from their pinned parents",()=>{
	assert.equal(sha256(raw),"a24652a81fb8b4533bff2e7c3af7b4d1e813ab5f4ff765cb99142cbf71e5604b");
	assert.equal(canonicalJson(oracleProcessAudit(accepted.rows)),raw.toString());
});
test("a missing author, changed public replay or altered binary cannot pass as a full comparison",()=>{
	const key="shop/ordinary-source";
	for(const change of [
		rows=>{delete rows["telemetry/reviewed-ir"];}
		, rows=>{rows[key]=rows["shop/reviewed-ir"];}
		, rows=>{rows[key].repair=rows[key].control;}
		, rows=>{rows[key].fixed=rows[key].repair;}
		, rows=>{rows[key].fixedBinaries.cpp.config="0".repeat(64);}
		, rows=>{delete rows[key].randomBinaries.c.pkg;}
	]) {
		const rows=structuredClone(accepted.rows);change(rows);
		assert.throws(()=>oracleProcessAudit(rows));
	}
});

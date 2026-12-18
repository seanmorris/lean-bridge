/** @file Verify the original seven field and callback contracts and rejection of incomplete downstream runs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockFieldOrigin,stockFieldSuites} from "../scripts/lib/stock-npm-field-origin.mjs";
import {checkFieldAuditBatch,checkGuardedFieldReports,fieldAuditRun,fieldAuditVerifier} from "../scripts/lib/stock-npm-field-audit.mjs";

const suites=["lists","aliases","compounds","variants","recursive","callback-checked-record","callback-subtype"];
test("the seven authenticated field and callback jobs reproduce both complete releases",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-field-process-audit.json",import.meta.url));
	assert.equal(sha256(raw),"c23d7db3834ce79519af9efd8b8c73fde4b6cad5772d198ed69ca233f96e595f");
	await checkFieldAuditBatch(JSON.parse(raw));
});
test("both field and callback producer families require the complete named report and its original positions",async()=>{
	const ids=new Set(),batch={};
	assert.deepEqual(stockFieldSuites.toSorted(),suites.toSorted());
	for(const [index,suite] of suites.entries())
	{
		const control=await stockFieldOrigin(suite,"control"),repair=await stockFieldOrigin(suite,"repair");
		const pair={control: canonicalJson(control.expected),repair: canonicalJson(repair.expected)};
		const {positions,records}=await checkGuardedFieldReports(suite,pair);
		const hosted={
			run: fieldAuditRun,verifier: fieldAuditVerifier,job: index+1,upload: index+11
			, bytes: 1,log: "1".repeat(64),digest: "sha256:"+"2".repeat(64)
		};
		batch[suite]={scope: "hosted-stock-npm-field-process-audit",suite,hosted,positions,records};
		ids.add(positions);
		assert.notEqual(records.control.parent,records.repair.parent);
		const affected=repair.callback?repair.expected.routes[0].clients:repair.expected.calls["ordinary-source"];
		affected.profiles["browser-worker"].phases.pop();
		await assert.rejects(checkGuardedFieldReports(suite,{...pair,repair: canonicalJson(repair.expected)}),/named applications/u);
	}
	assert.equal(ids.size,7);
	await checkFieldAuditBatch(batch);
	for(const change of [
		v=>{delete v.compounds;}
		, v=>{v.aliases.hosted.job=v.lists.hosted.job;}
		, v=>{v.aliases.hosted.upload=v.lists.hosted.upload;}
		, v=>{v.variants.positions=v.recursive.positions;}
		, v=>{v.lists.records.repair=v.lists.records.control;}
	]) {
		const altered=structuredClone(batch);change(altered);
		await assert.rejects(checkFieldAuditBatch(altered));
	}
});

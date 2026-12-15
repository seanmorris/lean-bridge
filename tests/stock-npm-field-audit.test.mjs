/** @file Verify the original seven field and callback contracts and rejection of incomplete downstream runs. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {stockFieldOrigin} from "../scripts/lib/stock-npm-field-origin.mjs";
import {checkGuardedFieldReports} from "../scripts/lib/stock-npm-field-audit.mjs";

const suites=["lists","aliases","compounds","variants","recursive","callback-checked-record","callback-subtype"];
test("both field and callback producer families require the complete named report and its original positions",async()=>{
	const ids=new Set();
	for(const suite of suites)
	{
		const control=await stockFieldOrigin(suite,"control"),repair=await stockFieldOrigin(suite,"repair");
		const pair={control: canonicalJson(control.expected),repair: canonicalJson(repair.expected)};
		const {positions,records}=await checkGuardedFieldReports(suite,pair);
		ids.add(positions);
		assert.notEqual(records.control.parent,records.repair.parent);
		const affected=repair.callback?repair.expected.routes[0].clients:repair.expected.calls["ordinary-source"];
		affected.profiles["browser-worker"].phases.pop();
		await assert.rejects(checkGuardedFieldReports(suite,{...pair,repair: canonicalJson(repair.expected)}),/named applications/u);
	}
	assert.equal(ids.size,7);
});

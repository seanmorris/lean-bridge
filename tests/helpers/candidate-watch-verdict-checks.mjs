/** @file Downstream Watch deployment positives, refusals and reproducibility are separate facts. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {watchDeploymentVerdict} from "../../scripts/lib/candidate-watch-verdict.mjs";

const read=name=>JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url)));
const baseline=read("wit-cursors-local"),observed=read("wit-cursors-deployment");
const sample=()=>{
	const report=structuredClone(baseline.client);
	for(const [key,row] of Object.entries(report.rows))row.checks.startup=observed.rounds[0][key].startup;
	return report;
};
const compare=(a,b=a)=>watchDeploymentVerdict(baseline.candidate,[a,b]);

test("both clean Watch builds reproduced the same startup paths and failure dispositions",()=>{
	assert.deepEqual(compare(sample()),observed);
	assert.equal(observed.identical,true);assert.equal(observed.status,"blocked");
	for(const r of observed.rounds)
	{
		assert.deepEqual(Object.values(r).map(x=>x.status),["passed","passed","linked-caller-failed-after-move","linked-caller-failed-after-move"]);
		for(const good of [r["canonical-ordinary"],r["canonical-reviewed"]])
			assert.deepEqual(good.startup.before,good.startup.after);
	}
});

test("Watch acceptance needs unchanged moved binaries, packaged startup libraries and agreement across builds",()=>{
	const report=sample();
	for(const [k,r] of Object.entries(report.rows))
	{
		if(!k.startsWith("pollable"))continue;
		const c=r.checks;c.relocated=true;c.after=c.before;c.runpath=["$ORIGIN/sdk/lib"];
		c.startup={before: c.startup.before,after: {...c.startup.before}};
		delete c.relinked;delete c.exit;delete c.unresolved;
	}
	assert.equal(compare(report).status,"passed");
	const altered=structuredClone(report),c=altered.rows["pollable-ordinary"].checks;
	c.runpath.push("/abandoned/sdk/lib");
	assert.equal(compare(altered).rounds[0]["pollable-ordinary"].status,"nonportable-search-path");
	assert.equal(compare(altered).status,"blocked");
	c.runpath.pop();altered.rows["pollable-ordinary"].archive="0".repeat(64);
	assert.equal(compare(report,altered).identical,false);assert.equal(compare(report,altered).status,"blocked");
	delete c.startup.after["lib/libwasmtime.so"];assert.throws(()=>compare(altered));
	delete altered.rows["pollable-ordinary"];assert.throws(()=>compare(altered));
});

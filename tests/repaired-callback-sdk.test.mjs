/** @file Neither a historical caller nor a single successful linking interface qualifies a repaired SDK. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compareNativeSdkDeliveries} from "../scripts/lib/repaired-callback-sdk-observations.mjs";
import {callbackRun,repairedCallbackJobs} from "../scripts/lib/successor-callback-runs.mjs";
test("the repaired SDK run cannot be confused with the earlier four-job matrix",()=>{
	const now=callbackRun("--repair"),old=callbackRun("--unified");
	assert.notEqual(now.product,old.product);assert.notEqual(now.runId,old.runId);assert.notEqual(now.verifier,old.verifier);
	assert.equal(new Set(Object.values(repairedCallbackJobs)).size,4);assert.throws(()=>callbackRun("--latest"));
});
for(const suite of ["c-callables","cpp-callables","c-structured-callables","cpp-structured-callables"])
	test(suite+" requires the selected runtime from both interfaces after moving",()=>{
		const raw=readFileSync(new URL("../docs/evidence/successor-c601940/native-callbacks/"+suite+"-hosted.json",import.meta.url)),r=JSON.parse(raw);
		r.scope="historical-native-sdk-control";r.log="a".repeat(64);r.installs={};
		for(const [route,b] of Object.entries(r.routes))
		{
			const ok={status: "passed",exit: 0,checks: b.checks,stdout: b.stdout,selected: b.selected,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]};
			r.installs[route]={binding: b.binding,receipt: b.receipt,archive: b.archive.sha256,caller: b.caller,manifest: b.manifest,unchangedExecutables: true,buildTree: ok,installed: {pkg: ok,config: ok},relocated: {pkg: ok,config: ok}};
		}
		const check=v=>compareNativeSdkDeliveries(suite,raw,v,true);
		assert.ok(check(r).rows.every(row=>!row.changed.length));assert.throws(()=>compareNativeSdkDeliveries(suite,raw,r));
		for(const change of [
			v=>{delete v.installs["reviewed-ir"].relocated.config;}
			, v=>{v.routes["ordinary-source"].header=v.log;}
			, v=>{v.installs["ordinary-source"].relocated.pkg={...v.installs["ordinary-source"].relocated.pkg,selected: {}};}
			, v=>{v.installs["reviewed-ir"].unchangedExecutables=false;}
			, v=>{v.observedPositions.pop();}
		]){const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));}
	});

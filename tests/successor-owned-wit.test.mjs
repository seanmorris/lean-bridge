/** @file Negative controls for successor WIT evidence scope and the original public fixture. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {installedOwnedCaller,installedWitCallerSource} from "../scripts/lib/candidate-owned-installed-shapes.mjs";
import {ownedWitDeploymentPositions,witOwnedReference} from "../scripts/lib/successor-wit-owned.mjs";

test("WIT ownership sites require all four packages and do not count wrappers as direct resource callbacks",async ()=>{
	const ref=await witOwnedReference(),rows=ref.map(p=>({path: p.route,profile: "wit-wasi",archive: {sha256: p.archive},receipt: p.receipt,source: p.tree,caller: p.caller.installed,checks: p.checks,sites: p.sites,contract: p.contract,api: p.api}));
	const ids=await ownedWitDeploymentPositions(rows);
	assert.equal(ids.length,24);assert.ok(!ids.includes("wit-wasi/resource/ordinary-source/callback-result"));
	assert.ok(ids.includes("wit-wasi/checked-record/reviewed-ir/callback-result"));
	for(const change of [
		r=>r.pop()
		, r=>{r[1].archive=r[0].archive;}
		, r=>{r[1].receipt=r[0].receipt;}
		, r=>{r[0].checks--;}
		, r=>{r[0].contract.callback=null;}
		, r=>{r[2].sites.resourceField="other";}
		, r=>{r[3].caller=r[2].caller;}
	]){
		const altered=structuredClone(rows);change(altered);await assert.rejects(ownedWitDeploymentPositions(altered));
	}
});
test("both independently authored ownership fixtures retain the exact Wasmtime call sites",()=>{
	const read=p=>readFileSync(new URL("../"+p,import.meta.url));
	for(const full of [true,false])
	{
		const raw=read("tests/fixtures/structured-types/owned-checked-record-"+(full?"installed":"result-only")+".c");
		const c=installedWitCallerSource(raw,full);
		assert.equal(sha256(c),installedOwnedCaller("wit",full,read).installed);
		assert.ok(c.includes("owned_checked_records_wasmtime_session_open"));assert.ok(c.includes("wit-wasi:"));
		assert.throws(()=>installedOwnedCaller("wit",full,()=>Buffer.from(c)));
	}
});

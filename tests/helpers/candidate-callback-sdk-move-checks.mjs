/** @file A successful link or a build-tree result cannot stand in for a working relocated callback program. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {callbackMovePins,callbackMoveVerdict} from "../../scripts/lib/candidate-callback-sdk-verdict.mjs";
import {checkoutCallbackCaller} from "../../scripts/lib/candidate-callback-sdk-caller.mjs";
import {callbackBytes} from "../../scripts/lib/candidate-callback-sdk-move.mjs";

const read=id=>JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url)));
const sources=Object.fromEntries(Object.keys(callbackMovePins).map(s=>[s,read("c-family-"+s)]));
test("all four downstream callers can be recovered byte-for-byte without CI storage",async()=>{
	for(const [suite,s] of Object.entries(sources))
	{
		const h=callbackBytes(await checkoutCallbackCaller(suite));assert.ok(s.rows.every(r=>r.caller===h),suite);
	}
});
test("default callback deployments bind every C and C++ source, archive, stdout and selected library to its own route",()=>{
	const frozen=read("native-callback-sdk-moves"),check=r=>callbackMoveVerdict(r,sources);
	assert.deepEqual([check(frozen).status,check(frozen).packages,check(frozen).failed.length],["blocked",8,24]);
	const edit=f=>{const r=structuredClone(frozen);f(r.trials["c-callables"]["ordinary-source"]);assert.throws(()=>check(r));};
	edit(r=>{r.caller=r.binding;});edit(r=>{r.buildTree.stdout=r.manifest;});edit(r=>{r.unchangedExecutables=false;});
	edit(r=>{r.installed.pkg.selected["libcallables.so"]=r.manifest;});edit(r=>{r.relocated.pkg.library="unrelated.so";});
	const missing=structuredClone(frozen);delete missing.trials["cpp-structured-callables"]["reviewed-ir"];assert.throws(()=>check(missing));
	// Synthetic repair, never an installed receipt. Both integrations must succeed using their moved SDK.
	const good=structuredClone(frozen);
	for(const both of Object.values(good.trials))for(const r of Object.values(both))
	{
		for(const stage of ["installed","relocated"])for(const via of ["pkg","config"])
			r[stage][via]={...r.buildTree,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]};
	}
	assert.equal(check(good).status,"passed");
	const bad=good.trials["c-callables"]["reviewed-ir"];
	for(const stage of ["installed","relocated"])bad[stage].pkg.search=[{tag: "RUNPATH",paths: ["/stale/sdk/lib"]}];
	assert.equal(check(good).failed.length,1);assert.equal(check(good).failed[0].reason,"nonportable-search");
});

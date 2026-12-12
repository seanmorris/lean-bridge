/** @file Reject incomplete or misattributed installed error observations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {pullsFailurePositions} from "../scripts/lib/repaired-pulls-failure-inventory.mjs";
const receipt=n=>JSON.parse(readFileSync(new URL("../docs/evidence/package-repair-f3376a0/"+n+".json",import.meta.url)));
const parent=receipt("npm-sync-gaps").suites.Pulls,real=receipt("pulls-failures");
test("declared error and EIO signatures require each installed release and consumer",()=>{
	const ids=pullsFailurePositions(parent,real);
	assert.deepEqual(ids,real.positions);assert.equal(new Set(ids).size,20);
	for(const mutate of [
		x=>{x.scope="single-build-pulls-failure-control";}
		, x=>{x.rows.splice(1,1);}
		, x=>{x.rows[0].sources["calls.mjs"]=x.rows[0].sources["worker.mjs"];}
		, x=>{delete x.rows[2].browsers.react.first.firefox;}
		, x=>{for(const phase of ["first","relocated"])x.rows[1].browsers.react[phase].chromium.observations.react.open="WebAssembly.RuntimeError";}
		, x=>{x.rows[0].named.resolved.direct["@lean-bridge/runtime"]="1.0.0";}
		, x=>{x.rows[0].react.framework[0].sha256=x.rows[0].react.framework[1].sha256;}
		, x=>{x.rows[3].contract.alternatives.pop();}
	]){
		const bad=structuredClone(real);mutate(bad);assert.throws(()=>pullsFailurePositions(parent,bad));
	}
});

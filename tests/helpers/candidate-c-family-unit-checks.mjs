/** @file Reject unobserved native callbacks, loader fallbacks, swapped routes and missing deployments. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addNativeUnitCells,checkNativeUnitLog} from "../../scripts/lib/candidate-c-family-unit.mjs";

const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("C and C++ Unit callbacks qualify exactly four distinct host and route pairs",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map();assert.equal(addNativeUnitCells(m,ledger,read),4);
	assert.deepEqual([...m.keys()],["c","cpp"].flatMap(p=>["ordinary-source","reviewed-ir"].map(r=>p+"/unit/"+r+"/callback-parameter")));
	assert.throws(()=>addNativeUnitCells(m,ledger,read));
	for(const change of [r=>{r.profile="c";},r=>{r.routes[1].model=r.routes[0].model;},r=>{r.routes[0].contract.position="result";},r=>{r.routes[0].observation.stages.pop();},r=>{r.routes[1].observation.log=r.routes[1].observation.log.replace("/tmp/moved/lib/libcallables.so","/usr/lib/libcallables.so");},r=>{r.caller=ledger.nativeUnitCallbacks.c.sha256;}])
	{
		const r=JSON.parse(read("cpp-unit-callback"));change(r);const raw=canonicalJson(r),map=new Map();
		const pins={...ledger.nativeUnitCallbacks,cpp: {...ledger.nativeUnitCallbacks.cpp,sha256: sha256(raw)}};
		assert.throws(()=>addNativeUnitCells(map,{...ledger,nativeUnitCallbacks: pins},k=>k==="cpp-unit-callback"?raw:read(k)));assert.equal(map.size,0);
	}
	const row=JSON.parse(read("c-unit-callback")).routes[0];
	for(const replace of [["canonical zero x5","canonical zero x0"],["/tmp/moved/lib/libcallables_gmp.so","/tmp/first/lib/libcallables_gmp.so"],["nonzero and null rejected","unchecked"]])
		assert.throws(()=>checkNativeUnitLog("c",row.observation.log.replace(...replace),row.executable,row.libs));
});

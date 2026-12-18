/** @file Ensure missing .NET observations, mismatched binaries and wrong callback positions never qualify. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addDotnetUnitCells,checkDotnetUnitLog} from "../../scripts/lib/candidate-dotnet-unit.mjs";

const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("two installed .NET Unit argument cells survive independently of repeated deployments",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map();
	assert.equal(addDotnetUnitCells(m,ledger,read),2);
	assert.deepEqual([...m.keys()],["dotnet/unit/ordinary-source/callback-parameter","dotnet/unit/reviewed-ir/callback-parameter"]);
	assert.throws(()=>addDotnetUnitCells(m,ledger,read));
	for(const alter of [r=>{r.routes[1].model=r.routes[0].model;},r=>{r.routes[0].contract.position="callback-result";},r=>{r.routes[0].observation.runs.pop();},r=>{delete r.routes[0].files["runtimes/linux-x64/native/libcallables.so"];},r=>{r.routes[1].observation.runs[1].nullRejected=false;},r=>{r.upload=1;}])
	{
		const r=JSON.parse(read("dotnet-unit-callback"));alter(r);const b=canonicalJson(r),map=new Map();
		assert.throws(()=>addDotnetUnitCells(map,{...ledger,dotnetUnitCallback: {...ledger.dotnetUnitCallback,sha256: sha256(b)}},k=>k==="dotnet-unit-callback"?b:read(k)));
		assert.equal(map.size,0);
	}
	const row=JSON.parse(read("dotnet-unit-callback")).routes[0];assert.throws(()=>checkDotnetUnitLog("glibc 2.43\nx86_64\nfirst\n",row.files));
});

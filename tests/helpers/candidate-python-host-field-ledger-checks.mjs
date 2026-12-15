/** @file Limit Rack coverage to two Python host-object fields. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addPythonHostFieldCells,pythonHostFieldKeys} from "../../scripts/lib/candidate-python-host-field-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("Rack contributes exactly two host-object field cases, without overwriting any prior evidence",()=>{
	const ledger=JSON.parse(read("ledger")),map=new Map(),keys=["python/host-object/ordinary-source/field","python/host-object/reviewed-ir/field"];
	assert.equal(addPythonHostFieldCells(map,ledger,read),2);assert.deepEqual([...map.keys()],keys);
	const conflict=new Map([[keys[1],"prior"]]);assert.throws(()=>addPythonHostFieldCells(conflict,ledger,read));assert.deepEqual([...conflict],[[keys[1],"prior"]]);
});
test("Rack rejects field substitutions, missing builds, wrong CPython ABI, manual runtime installs and unrelated caller reports",()=>{
	for(const change of [
		r=>{r.floors["311"].facts.ordinary.sites.fields=["self"];}
		, r=>{r.floors["312"].builds.pop();}
		, r=>{r.floors["311"].facts.ordinary.packs.component.artifact.path=r.floors["312"].facts.ordinary.packs.component.artifact.path;}
		, r=>{r.floors["311"].installs.reviewed.resolved.runtime.requested=true;}
		, r=>{r.floors["312"].installs.ordinary.relocated={};}
		, r=>{r.floors["311"].builds[1].executions.ordinary=r.floors["311"].builds[1].executions.reviewed;}
		, r=>{r.hosted.uploads["311-second"].upload=r.hosted.uploads.control.upload;}
	]){const r=JSON.parse(read("python-host-fields"));change(r);assert.throws(()=>pythonHostFieldKeys(r));}
});

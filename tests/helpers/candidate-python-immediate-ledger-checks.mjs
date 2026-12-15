/** @file Count the two Python iterator signatures without partial updates. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addImmediatePythonCells,immediatePythonKeys} from "../../scripts/lib/candidate-python-immediate-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("only Python's two immediate signatures are new; a late duplicate leaves the map untouched",()=>{
	const map=new Map(),want=["python/iterator/ordinary-source/signature","python/iterator/reviewed-ir/signature"];assert.equal(addImmediatePythonCells(map,ledger,read),2);assert.deepEqual([...map.keys()],want);
	const conflict=new Map([[want[1],"old"]]);assert.throws(()=>addImmediatePythonCells(conflict,ledger,read));assert.deepEqual([...conflict],[[want[1],"old"]]);
});
test("changing a frozen tree, wheel resolution, interpreter, finalizer, archive upload or build cannot acquire credit",()=>{
	for(const mutate of [
		x=>{delete x.floors["311"];}
		, x=>{x.floors["312"].installs.ordinary.resolved.runtime.requested=true;}

		, x=>{x.floors["311"].facts.reviewed.sites.units.protocol.close="Counting.finish";}
		, x=>{x.floors["312"].installs.reviewed.relocated["fork.py"]="ok";}
		, x=>{x.hosted.uploads["311-second"].upload=x.hosted.uploads.control.upload;}
		, x=>{x.floors["312"].builds[0].facts="f".repeat(64);}]){
		const x=JSON.parse(read("python-immediate"));mutate(x);assert.throws(()=>immediatePythonKeys(x));
		const b=Buffer.from(canonicalJson(x)),map=new Map();assert.throws(()=>addImmediatePythonCells(map,{...ledger,pythonImmediate: {...ledger.pythonImmediate,sha256: sha256(b)}},()=>b));assert.equal(map.size,0);
		}
});

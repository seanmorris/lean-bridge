import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addClrWorkerCells,clrWorkerKeys} from "../../scripts/lib/candidate-clr-worker-cells.mjs";
import {checkClrWorkerTrial,workerHash} from "../../scripts/lib/candidate-clr-worker-replay.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
const r=JSON.parse(read("clr-workers")),ledger=JSON.parse(read("ledger"));
test("both CLR author routes admit only the two direct and two callback positions",()=>{
	const keys=["ordinary-source","reviewed-ir"].flatMap(a=>["parameter","result","callback-parameter","callback-result"].map(p=>"dotnet/host-object/"+a+"/"+p));
	const cells=new Map();assert.equal(addClrWorkerCells(cells,ledger,read),8);assert.deepEqual([...cells.keys()],keys);
	const dupe=new Map([[keys.at(-1),"prior"]]);assert.throws(()=>addClrWorkerCells(dupe,ledger,read));assert.equal(dupe.size,1);
});
test("a substituted peer, wrong callback, missed process order or missing shutdown is not worker evidence",()=>{
	for(const edit of [
		t=>{t.packs.peer.dll=t.packs.ordinary.dll;},t=>{t.packs.reviewed.contract.callback=t.packs.ordinary.contract.box;},
		t=>{t.results[0].packages.reverse();},t=>{t.results[1].consumers[2]=t.results[1].consumers[0];},
		t=>{t.results[0].consumers.pop();}
	]){const t=structuredClone(r.passes.first);edit(t);assert.throws(()=>checkClrWorkerTrial(t));}
});
test("reused upload, different caller, repeated TAP or divergent package invalidates a rehashed report",()=>{
	for(const edit of [
		x=>{x.hosted.uploads["second-peer"]=x.hosted.uploads["first-peer"];},
		x=>{x.control.inputs["tests/fixtures/dotnet-host-workers/Installed.cs"]="a".repeat(64);},
		x=>{x.passes.second.tap=x.passes.first.tap;},x=>{x.passes.second.packs.reviewed.manifest="a".repeat(64);}
	]){
		const x=structuredClone(r);edit(x);for(const p of ["first","second"])x.control.passes[p]=workerHash(x.passes[p]);x.comparison=workerHash(x.control);
		assert.throws(()=>clrWorkerKeys(x));
	}
});

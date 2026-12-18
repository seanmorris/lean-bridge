/** @file Limit C# asynchronous signature credit to the primary enumerator. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addClrDeliveryCells,clrDeliveryKeys} from "../../scripts/lib/candidate-clr-delivery-cells.mjs";
import {addClrCursorCells} from "../../scripts/lib/candidate-clr-cursor-cells.mjs";
import {clrCursorSources,deriveClrCursors} from "../../scripts/lib/candidate-clr-worker-cursors.mjs";
const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),r=JSON.parse(read("clr-worker-delivery")),donor=JSON.parse(read("clr-workers"));
test("only the primary C# async enumerator earns two signature cells, atomically",()=>{
	const keys=["dotnet/async-iterator/ordinary-source/signature","dotnet/async-iterator/reviewed-ir/signature"];
	const cells=new Map();assert.equal(addClrCursorCells(cells,ledger,read),2);assert.deepEqual([...cells.keys()],keys);
	const collision=new Map([[keys[1],"prior"]]);assert.throws(()=>addClrCursorCells(collision,ledger,read));assert.equal(collision.size,1);
	for(const field of ["clrWorkerDelivery","clrWorkers"])
{const l={...ledger};delete l[field];assert.throws(()=>addClrCursorCells(new Map(),l,read));}
	const l={...ledger};delete l.clrAsyncIterator;assert.equal(addClrCursorCells(new Map(),l,read),0);
});
test("a peer-only protocol, a substituted installed assembly and an omitted caller check cannot justify the C# signature",()=>{
	const c=JSON.parse(read("clr-async-iterator")),packages=()=>Object.fromEntries(Object.entries(c.routes).map(([k,{site,facade,assembly}])=>[k,structuredClone({site,facade,assembly})]));
	for(const mutate of [p=>{p.ordinary.site.protocol.open="Workers.seriesIO";},p=>{p.reviewed.assembly=p.ordinary.assembly;}])
{
		const p=packages();mutate(p);assert.throws(()=>deriveClrCursors(r,donor,p,c.inputs));
}
	const src=file=>readFileSync(new URL("../../tests/fixtures/dotnet-host-workers/"+file,import.meta.url));
	assert.throws(()=>clrCursorSources(f=>f==="Installed.cs"?Buffer.from(src(f).toString().replace("Check(!await c.MoveNextAsync());","")):src(f)));
});
test("CLR delivery credits ten named signatures atomically and nothing for stream exhaustion",()=>{
	const map=new Map(),keys=clrDeliveryKeys(r,donor);assert.equal(addClrDeliveryCells(map,ledger,read),10);assert.deepEqual([...map.keys()],keys);assert.ok(!keys.some(k=>k.includes("iterator")));
	const dup=new Map([[keys.at(-1),"prior"]]);assert.throws(()=>addClrDeliveryCells(dup,ledger,read));assert.equal(dup.size,1);
});
test("recomputed report digest cannot hide a changed restored release, substituted assembly or missing SDK-free run",()=>{
	for(const change of [
		x=>{x.report.records.first.ordinary.restored.peer=x.report.records.first.ordinary.restored.ordinary;}
		, x=>{x.report.records.first.ordinary.files["LeanBridge.Workshop.dll"]=x.report.records.first.ordinary.files["LeanBridge.Peer.dll"];}
		, x=>{x.report.records.second.reviewed.outputs.relocated.delivery=x.report.records.second.reviewed.outputs.installed.shutdown;}
		, x=>{delete x.report.records.first.reviewed.outputs.installed;}
		, x=>{x.report.ids["second-peer"]=x.report.ids["first-peer"];}
		, x=>{x.report.inputs["Delivery.cs"]=x.report.inputs["Installed.cs"];}
		, x=>{for(const r of ["ordinary","reviewed"])x.report.site[r].sites["Workers.outcome"].effect="EIO";}
	]){const bad=structuredClone(r);change(bad);bad.comparison=sha256(canonicalJson(bad.report));assert.throws(()=>clrDeliveryKeys(bad,donor));}
});

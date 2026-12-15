/** @file Only a complete, two-route PHP-Wasm deployment can contribute these twenty cases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addZendWorkerCells,zendWorkerKeys} from "../../scripts/lib/candidate-zend-worker-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
const ledger=JSON.parse(read("ledger"));
test("Zend worker evidence covers four object positions and six signatures per route, and cannot partially overlap",()=>{
	const rows=new Map();assert.equal(addZendWorkerCells(rows,ledger,read),20);
	for(const route of ["ordinary-source","reviewed-ir"])
{
		for(const p of ["parameter","result","callback-parameter","callback-result"])assert.ok(rows.has("php-wasm/host-object/"+route+"/"+p));
		for(const shape of ["io","eio","declared-error","task","cancellation","async-iterator"])assert.ok(rows.has("php-wasm/"+shape+"/"+route+"/signature"));
}
	const last=[...rows.keys()].at(-1),existing=new Map([[last,"prior"]]);assert.throws(()=>addZendWorkerCells(existing,ledger,read));assert.deepEqual([...existing],[[last,"prior"]]);
});
test("reject manual runtime wiring, missing browsers, substituted peer installs, fake pull protocol or repeated uploads",()=>{
	const cases=[
		r=>{r.applications.ordinary.installed.npm.direct["@lean-bridge/runtime"]="1";}
		, r=>{delete r.applications.reviewed.runs.relocated.chromium;}
		, r=>{r.applications.reviewed.installed.npm.packages["@example/php-sidekick"].archive="1".repeat(64);}
		, r=>{r.archives.peer.sites.openCursor.protocol.next="Workshop.close";}
		, r=>{r.archives.reviewed.review=null;}
		, r=>{r.hosted.uploads.second.upload=r.hosted.uploads.first.upload;}
	];
	for(const mutate of cases)
{const r=JSON.parse(read("zend-workers"));mutate(r);assert.throws(()=>zendWorkerKeys(r));}
});

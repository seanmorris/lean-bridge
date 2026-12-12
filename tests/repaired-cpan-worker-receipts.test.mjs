import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {checkRepairedCpanWorkerProducer,cpanWorkerReferences} from "../scripts/lib/repaired-cpan-worker-receipts.mjs";
import {checkStockWorkerMatrix} from "../scripts/lib/repaired-cpan-worker-consumers.mjs";
test("the CPAN producer is bound to both authored builds and all 96 hosted traces",async()=>{
	const {producer,old,ids}=await cpanWorkerReferences();assert.equal(new Set(ids).size,20);
	const ir=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-worker-review.json",import.meta.url)));
	for(const change of [p=>{p.hosted.uploads["first-peer"]=p.hosted.uploads["first-reviewed"];},p=>{p.captures[1].builds[2].author=p.captures[0].builds[2].author;},
		p=>{p.installs[2].evidence.Peer=p.installs[2].evidence.Workshop;},p=>{p.installs.pop();},p=>{p.scope=old.scope;}]){
		const r=structuredClone(producer);change(r);assert.throws(()=>checkRepairedCpanWorkerProducer(r,old,ir));
	}
});
test("the 16 offline cpanm controls distinguish ABI, mode, both module names, runtime selection and moved output",async()=>{
	const {old,control}=await cpanWorkerReferences();
	for(const change of [r=>{r.pop();},r=>{r[0]=r[1];},r=>{r[0].resolution.requested.push("LeanBridge::Runtime");},
		r=>{delete r[0].feed["Future-0.54"];},r=>{r[0].traces["LeanBridge::Peer"].xs=r[0].traces["LeanBridge::Workshop"].xs;},
		r=>{r[1].relocated.result.orders[0].policy.liveIdentities++;},r=>{r[2].traces["LeanBridge::Workshop"].operation="prebuilt-xs";},
		r=>{r[0].sourcePin=r[0].index;}]){const rows=structuredClone(control.rows);change(rows);assert.throws(()=>checkStockWorkerMatrix(old,rows));}
});

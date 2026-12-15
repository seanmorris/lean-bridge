/** @file Verify the exact C# worker title and result in Node TAP. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {clrWorkerPublicContract,clrWorkerPositions,checkClrWorkerRuns,clrWorkerTapResults,clrWorkerTestTitle} from "../../scripts/lib/candidate-clr-worker-witness.mjs";
const box={kind: "named",id: "Box"},cb={kind: "named",id: "Relay"},arg=type=>({type});
const ir={declarations: [{source: {declaration: "Workers.identityNow"},parameters: [arg(box)],result: arg(box)},{source: {declaration: "Workers.relay"},parameters: [arg(box),arg(cb)]}],types: [{id: "Relay",kind: "callback",callable: {parameters: [arg(box)],result: arg(box)}}]};
test("read the real Node TAP encoding of a C# title without accepting a substituted or skipped test",()=>{
	const rows=[{route: "ordinary"},{route: "reviewed"}],env={...process.env};delete env.NODE_TEST_CONTEXT;
	const emit="require('node:test')("+JSON.stringify(clrWorkerTestTitle)+",t=>"+JSON.stringify(rows)+".forEach(x=>t.diagnostic(JSON.stringify(x))))";
	const original=execFileSync(process.execPath,["--test-reporter=tap","-e",emit],{env,encoding: "utf8"});assert.deepEqual(clrWorkerTapResults(original),rows);
	for(const bad of [original.replaceAll("C\\#","Java"),original.replace("ok 1 -","not ok 1 -"),original.replace("# skipped 0","# skipped 1"),original.replace('# {"route":"reviewed"}',"")])assert.throws(()=>clrWorkerTapResults(bad));
});
test("a CLR receiver cannot stand in for a distinct callback input or returned application object",()=>{
	assert.deepEqual(clrWorkerPublicContract(ir),{box: "Box",callback: "Relay",positions: clrWorkerPositions});
	for(const edit of [v=>{v.declarations[0].result=arg(cb);},v=>{v.types[0].callable.result=arg(cb);},v=>{v.types[0].callable.parameters=[];},v=>{v.declarations.push(v.declarations[1]);}])
{const x=structuredClone(ir);edit(x);assert.throws(()=>clrWorkerPublicContract(x));}
});
test("owner teardown requires a drained native ledger and both process load orders",()=>{
	const text=": worker identity, callbacks, errors, cursors, cancellation, binding isolation and shared retirement";
	const ok=["ab: retired native drain: 2 -> 0","ab"+text,"ba: retired native drain: 0 -> 0","ba"+text,"owner shutdown cancelled outstanding work; both bindings survived"];assert.ok(checkClrWorkerRuns(ok));
	for(const [i,s] of [[0,"ab: retired native drain: 2 -> 1"],[3,ok[1]],[4,"one binding survived"]])
{const fail=[...ok];fail[i]=s;assert.throws(()=>checkClrWorkerRuns(fail));}
});

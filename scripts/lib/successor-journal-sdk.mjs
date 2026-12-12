/** @file The stock Journal clients distinguish filesystem IO, a typed EIO failure, and Except returned as data. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {journalBinding,journalDocument,journalReview} from "./successor-journal-contract.mjs";

const trees={ordinary: "5622e17de5d82ffc1f473141f213b202ae99839cc04b5d511abfe141be990c62",reviewed: "4b4814aa352c9e9247241512e918d41d6aa86d402d04218523217cce442021c0"};
const callers={c: "15bbb0c9f1a7a7a1b1d407f3eb3e691a3acb794e53fdf736efc39859645b2969",cpp: "7bdd844574dc356d0642c39393a7c0d49bed72d6c8cd4c448fcc84b910810998"};
const projectHash="2fffcab7d9a3e35776a168cbd98f67b302fd0b25c607f29b5a5c632726bd0846";
const client=(host,read)=>{
	assert.ok(Object.hasOwn(callers,host));const caller=read("tests/fixtures/native-sync-io-clients/consumer."+host);
	const cmake=readFileSync(new URL("../../tests/fixtures/successor-journal/CMakeLists.txt",import.meta.url));
	assert.equal(sha256(caller),callers[host]);assert.equal(sha256(cmake),projectHash);return {caller,project: {source: cmake.toString(),target: "journal-client"}};
};
const prepareCall=cwd=>writeFile(join(cwd,"state"),"open",{flag: "wx"});
const checkEffects=async cwd=>{
	const state=await readFile(join(cwd,"state"),"utf8");assert.equal(state,"closed","Journal.store must change the downstream application's file");
	return {state};
};
const checkTrial=t=>{
	for(const o of [t.buildTree,...[t.installed,t.relocated,t.reoccupied].flatMap(s=>[s.pkg,s.config])])assert.deepEqual(o.effects,{state: "closed"});
};
export const journalSpec={
	module: "Journal"
	, suite: "journal"
	, fixture: "native-sync-io"
	, kind: "io"
	, lean: "95d47520a1fafa7b9a0f874c1d5146d33c590441c51fe0f553aea615616a4f9a"
	, trees: {c: trees,cpp: trees}
	, callers
	, cmake: {c: projectHash,cpp: projectHash}
	, output: {c: "",cpp: ""}
	, client
	, sites: ["declared-error","eio","io"]
	, review: journalReview
	, binding: journalBinding
	, document: journalDocument
	, pkgName: h=>h==="cpp"?"journal-cpp":"journal"
	, prepareCall,checkEffects,checkTrial
	, checkSelection: (e,m)=>{
		assert.deepEqual([e.selection.synchronousIO,e.selection.taskExports,e.selection.asyncIterators],[true,[],[]]);
		if(m.ecosystem==="cpp")
		{assert.equal(m.cppSyncSupportAbi,1);assert.equal(m.cppTaskSupportAbi,undefined);}
	}
};

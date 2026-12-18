/** @file Wasmtime's original and independent Fin callers and declarations must survive relocation. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";
import {checkWitFinExports,originalWitFinProgram,witFinOriginal,witFinBoundary,witFinSymbols,witDirectFinObserved} from "../scripts/lib/candidate-wit-direct-fin.mjs";
test("the exact original WIT caller permits only the three fixed wide-bound substitutions",()=>{
	const source=readFileSync("tests/wit-fin.test.mjs","utf8");assert.equal(sha256(originalWitFinProgram(source)),witFinOriginal);
	assert.equal(sha256(readFileSync("tests/fixtures/candidate-direct-fin/bounds-wit.c")),witFinBoundary);
	assert.throws(()=>originalWitFinProgram(source.replace("rejected(\"label\", arguments","rejected(\"other\", arguments")));
	const interfaces=["api","native"].map(name=>({name,functions: Object.fromEntries(witFinSymbols.map(s=>[s,{}]))}));assert.deepEqual(checkWitFinExports({interfaces}),witFinSymbols);
	delete interfaces[1].functions.mirror;assert.throws(()=>checkWitFinExports({interfaces}));
});
test("the Wasmtime client must actually repeat the public values and all 1013 rejections",()=>{
	const rows=[["original",witFinOriginal,2027,1013,[]],["boundary",witFinBoundary,14,0,[portableFinOutput]]].map(([id,source,checks,rejections,results])=>{
		const cold={hostVersion: "42.0.1",checks,rejections,results};return {id,source,cold,relocated: structuredClone(cold),coldRuns: 2,record: "a".repeat(64)};
	});
	const client={archive: "b".repeat(64),rows};assert.equal(witDirectFinObserved("wit-wasi",client).observations.length,2);
	for(const edit of [v=>{v.rows[0].relocated.rejections--;},v=>{v.rows[1].cold.results=[];},v=>{v.rows.reverse();},v=>{v.rows[0].coldRuns=1;}])
	{const x=structuredClone(client);edit(x);assert.throws(()=>witDirectFinObserved("wit-wasi",x));}
});

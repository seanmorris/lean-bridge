import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {languageProofClients,languageProofTest} from "../scripts/lib/language-proof-acceptance.mjs";
import {checkPackagedProofPythonFloors,checkProofPythonRoute} from "../scripts/lib/candidate-proof-python.mjs";
test("language runners use the original positive and rejected client on both products",()=>{
	for(const rev of ["c601940973e36c37c08b118f29538180f435b2ae","f3376a057d6bef9e0a88ea157d7e21c4245dfcf9"]){
		const src=p=>execFileSync("git",["show",rev+":"+p]),original=src("tests/direct-proof-erasure-language-installed.test.mjs");
		assert.equal(sha256(original),languageProofTest);
		for(const [p,c] of Object.entries(languageProofClients)){
			assert.equal(sha256(src("tests/fixtures/direct-proof-erasure-consumers/"+p+"."+c.ext)),c.caller);
			assert.ok(original.toString().includes(JSON.stringify(c.invalid)));
		}
	}
});
test("new wheel checks keep both Python floors, exact inner identity and the original historical pins",async()=>{
	const data=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/direct-proof-language-python.json",import.meta.url)));
	for(const {route,python:p,build} of data.routes){
		checkProofPythonRoute(p,route,build);
		const check=(rows,inner=p.rows[0].innerReceipt)=>checkPackagedProofPythonFloors(rows,route,inner);
		check(p.rows);assert.throws(()=>check(p.rows.slice(0,1)));assert.throws(()=>check(p.rows,"0".repeat(64)));
		for(const mutate of [r=>r.reverse(),r=>{r[1].runs[1].relocated=false;},r=>{r[0].runs[0].result.diagnostic="import failed";}]){
			const rows=structuredClone(p.rows);mutate(rows);assert.throws(()=>check(rows));
		}
		assert.throws(()=>checkProofPythonRoute({...p,archiveSha256:"0".repeat(64)},route,build));
	}
});

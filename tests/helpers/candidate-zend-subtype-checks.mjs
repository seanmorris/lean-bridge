import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {phpWasmSubtypeReview,phpWasmSubtypeRefinements} from "./php-wasm-subtype-fixture.mjs";
import {zendFinTuples} from "../../scripts/lib/candidate-zend-direct-fin.mjs";
import {wrapSignaturePhp} from "../../scripts/lib/candidate-zend-signatures.mjs";
import {checkZendSubtypeExecutions,zendSubtypeDeclarations,zendSubtypeInputs,zendSubtypePins} from "../../scripts/lib/candidate-zend-subtype.mjs";
test("the projected Subtype result has no checked input constructor attached to it",()=>{
	const ir=phpWasmSubtypeReview(),s=zendSubtypeDeclarations(ir,phpWasmSubtypeRefinements);
	assert.deepEqual(s["Subtypes.pad"].result,{kind:"subtype",constructor:null});
	for(const [name,field] of [["pad","result"],["secondEven","parameters"]]){
		const wrong=structuredClone(ir),d=wrong.declarations.find(x=>x.name===name);
		const ext=d.source.extensions["lean-lang.org/refinements"];
		if(field==="result")ext.result.constructor="Subtypes.checkedEven";else ext.parameters[0].constructor="Subtypes.checkedEven";
		assert.throws(()=>zendSubtypeDeclarations(wrong,phpWasmSubtypeRefinements));
	}
});
test("all twelve wasm32 configurations must report the exact original and boundary outcomes",()=>{
	for(const [id,output] of [["original","subtype-ok:2024\n"],["boundary","subtype-boundaries:9\n"]]){
		const tuples=zendFinTuples.map(at=>({at,observation:{php:"8.4.1",word_bits:32,output}}));
		assert.equal(tuples.length,12);checkZendSubtypeExecutions(id,tuples);
		for(const change of [t=>t.pop(),t=>{t[0]=t[1];},t=>{t[0].observation.word_bits=64;},t=>{t[1].observation.output="ok";}]){
			const bad=structuredClone(tuples);change(bad);assert.throws(()=>checkZendSubtypeExecutions(id,bad));
		}
	}
});
const cwd=process.env.LEAN_BRIDGE_ZEND_SUBTYPE_INPUT;
if(cwd)test("frozen ordinary and independently reviewed Subtype projects yield distinct pinned trees and both callers parse",async t=>{
	const hash=x=>sha256(canonicalJson(x)),v=await zendSubtypeInputs(cwd),scratch=await mkdtemp(join(tmpdir(),"lb-zend-subtype-test-"));t.after(()=>rm(scratch,{recursive:true}));
	assert.equal(hash(v.sources),zendSubtypePins.sources);assert.equal(hash(v.review),zendSubtypePins.reviewSha);
	const {inspectLeanProject}=await v.load("src/analyze/lean-project.mjs");
	for(const [route,tree] of Object.entries(zendSubtypePins.trees)){
		const out=join(scratch,route),cfg=await v.configure(out,route);
		assert.equal(Boolean(cfg.contracts),route==="ordinary-source");assert.equal((await inspectLeanProject(out)).sourceTreeSha256,tree);
	}
	for(const bytes of [v.client["php-wasm"],v.bounds["php-wasm"]])for(const mode of ["weak","strict"]){
		const body=wrapSignaturePhp(bytes,mode);assert.ok(body.includes(bytes.toString().split("require 'vendor/autoload.php';\n")[1]));execFileSync("php",["-n","-l"],{input:body});
	}
	for(const a of ["composer","embedded"])assert.deepEqual(JSON.parse(v.request(a)),{module:"LeanSubtypes",operations:{probe:"half"},autoload:a==="composer"?"vendor/autoload.php":"vendor/lean-bridge-subtypes/wasm/bootstrap.php"});
});

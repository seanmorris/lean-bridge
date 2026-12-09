/** @file The wasm32 harness must execute the public PHP body and check every deployment arrangement. */
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {composerDeclarations,composerSignatures} from "../../scripts/lib/candidate-composer-signatures.mjs";
import {zendFinTuples} from "../../scripts/lib/candidate-zend-direct-fin.mjs";
import {wrapSignaturePhp,zendSignatureRequest,checkZendSignatureExecutions,zendSignatureInputs,zendSignaturePins,zendSignatureProjection} from "../../scripts/lib/candidate-zend-signatures.mjs";
for(const id of Object.keys(zendSignaturePins)){
	test(id+" requires the actual output in every wasm32 mode, realm, loading order and installation",()=>{
		const spec=composerSignatures[id],p=zendSignatureProjection[id];
		const [embedded,composer]=["embedded","composer"].map(r=>JSON.parse(zendSignatureRequest(id,r)));
		assert.deepEqual([embedded.autoload,composer.autoload],["vendor/"+p.composer+"/bootstrap.php","vendor/autoload.php"]);
		assert.deepEqual(embedded.operations,{probe:p.probe});assert.equal(embedded.module,p.namespace);assert.throws(()=>zendSignatureRequest(id,"native"));
		for(const which of ["original","boundary"]){
			const rows=zendFinTuples.map(at=>({at,observation:{php:"8.4.1",word_bits:32,output:spec[which]}}));
			checkZendSignatureExecutions(id,which,rows);
			for(const mutate of [xs=>xs.pop(),xs=>{xs[0].at=xs[1].at;},xs=>{xs[1].observation.output="";},xs=>{xs[0].observation.word_bits=64;}]){
				const wrong=structuredClone(rows);mutate(wrong);assert.throws(()=>checkZendSignatureExecutions(id,which,wrong));
			}
		}
	});
	const cwd=process.env.LEAN_BRIDGE_ZEND_SIGNATURE_INPUT;
	if(cwd)test(id+" reconstructs both frozen wasm32 author trees, reviewed signature, and real PHP clients",async t=>{
		const input=await zendSignatureInputs(cwd,id),pin=zendSignaturePins[id],root=await mkdtemp(join(tmpdir(),"lb-zend-signature-test-"));t.after(()=>rm(root,{recursive:true,force:true}));
		assert.equal(sha256(canonicalJson(input.sources)),pin.sources);assert.equal(sha256(canonicalJson(input.review)),pin.reviewSha);composerDeclarations(id,input.review);
		const {inspectLeanProject}=await input.load("src/analyze/lean-project.mjs");
		for(const [r,tree] of Object.entries(pin.trees)){const dir=join(root,r);await input.configure(dir,r);assert.equal((await inspectLeanProject(dir)).sourceTreeSha256,tree);}
		for(const b of [input.client["php-wasm"],input.bounds["php-wasm"]])for(const m of ["weak","strict"]){
			const code=wrapSignaturePhp(b,m);assert.ok(code.includes(b.toString().split("require 'vendor/autoload.php';\n")[1]));
			execFileSync("php",["-n","-l"],{input:code});
		}
	});
}
test("the PHP wrapper changes only strictness, autoload and output transport",()=>{
	const body="echo \"actual check output\\n\";\n",src="<?php\ndeclare(strict_types=0);\nrequire 'vendor/autoload.php';\n"+body;
	const weak=wrapSignaturePhp(src,"weak");assert.ok(weak.includes(body));assert.ok(!weak.includes("vendor/autoload.php"));
	assert.equal(wrapSignaturePhp(src,"strict"),weak.replace("strict_types=0","strict_types=1"));
	assert.throws(()=>wrapSignaturePhp(src.replace("require ","include "),"weak"));assert.throws(()=>wrapSignaturePhp(src,"mock"));
});

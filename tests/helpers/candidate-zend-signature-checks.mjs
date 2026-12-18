/** @file The wasm32 harness must execute the public PHP body and check every deployment arrangement. */
import "./candidate-zend-subtype-checks.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {composerDeclarations,composerSignatures} from "../../scripts/lib/candidate-composer-signatures.mjs";
import {zendFinTuples,zendFinArchives} from "../../scripts/lib/candidate-zend-direct-fin.mjs";
import {wrapSignaturePhp,zendSignatureRequest,checkZendSignatureExecutions,zendSignatureInputs,zendSignaturePins,zendSignatureProjection} from "../../scripts/lib/candidate-zend-signatures.mjs";
import {checkZendSignatureSteps,zendProducerFor} from "../../scripts/lib/candidate-zend-signature-origin.mjs";
import {checkZendSignatureClient} from "../../scripts/lib/candidate-zend-signature-replay.mjs";
import {checkZendSignatureCapture,repairedZendSignatureSources,signatureSnapshots,signatureSourceChange} from "../../scripts/lib/repaired-zend-signature-build.mjs";
import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
test("repaired wasm32 signature captures bind independent roots, source, snapshot and all three package roles",()=>{
	const hash=v=>sha256(canonicalJson(v)),suite="dependent",route="ordinary-source",pass="first",tree=zendSignaturePins[suite].trees[route],config=sha256("{}"),review=null;
	const profile="php-wasm-copied-v1",component={id: "example"},bindingIrSha256=sha256("binding"),runtimeIdentity=sha256("runtime");
	const model={component,bindingIrSha256,profile,pointerBits: 32,byteOrder: "little",sourceIdentity: {sourceTreeSha256: tree,exportConfigurationSha256: config,exportConfigurationSource: "{}"}};
	const packs=["api","component","runtime"].map(role=>({role,name: "example-"+role,ecosystem: role==="api"?"composer":"npm",version: "1.0.0",artifacts: [{path: "packages/php-wasm/archives/"+role,bytes: 3,sha256: sha256(role)}]}));
	const receipt={source: {treeSha256: tree},profiles: [{id: profile,bindingIrSha256,runtimeIdentity}],packages: packs};
	const manifest={schemaVersion: 1,component,profile,bindingIrSha256,runtimeIdentity,source: {treeSha256: tree,lakeSnapshotSha256: signatureSnapshots[suite][route],toolchain: "leanprover/lean4:v4.32.2"},configurationSha256: config,packageSet: "packages/php-wasm/php-wasm-package-set.json",packages: packs.map(({artifacts: [a],...p})=>({...p,...a,archive: p.role}))};
	const c={product: workshopPackageProduct,route,pass,cache: {policy: "off",directory: null},targets: ["php-wasm"],author: sha256("author"),output: sha256("output"),config,review,model: hash(model),receipt: hash(receipt),manifest};
	const args={suite,route,pass,tree,config,review,model,receipt,roots: new Set()};
	checkZendSignatureCapture(c,args);assert.throws(()=>checkZendSignatureCapture(c,args),/reused/u);
	for(const change of [x=>x.manifest.packages.shift(),x=>x.manifest.packages[0].sha256=sha256("wrong"),x=>x.manifest.configurationSha256=sha256("wrong"),x=>x.manifest.source.lakeSnapshotSha256=signatureSnapshots[suite]["reviewed-ir"],x=>x.review=sha256("wrong"),x=>x.output=x.author,x=>x.cache.policy="on"])
{
		const wrong=structuredClone(c);change(wrong);assert.throws(()=>checkZendSignatureCapture(wrong,{...args,roots: new Set()}));
}
	const [file,old,current]=signatureSourceChange,earlier=hash({[file]: old,client: "unchanged"});
	assert.equal(repairedZendSignatureSources({[file]: current,client: "unchanged"},earlier),hash({[file]: current,client: "unchanged"}));
	assert.throws(()=>repairedZendSignatureSources({[file]: current,client: "different"},earlier));
});
test("scoped and unscoped components keep the packager's canonical dependency order",()=>{
	const runtime={ecosystem: "npm",name: "@lean-bridge/php-wasm-copied-runtime",version: "1.0.0"};
	for(const [name,runtimeFirst] of [["@example/optionalparameters-php-wasm",false],["dependentfin-wasm",true]])
{
		const component={ecosystem: "npm",name,version: "1.0.0"},api={ecosystem: "composer",name: "example/project",version: "1.0.0"};
		const before=runtimeFirst?[runtime,component]:[component,runtime];
		const rows=[[api,"api",before],[component,"component",[runtime]],[runtime,"runtime",[]]].map(([c,role,requires])=>({...c,target: "php-wasm",role,requires,artifacts: [{sha256: sha256(role)}]}));
		const settings={npm: component,composer: api};zendFinArchives(rows,settings);
		for(const wrong of [[...before].reverse(),[component],[runtime,runtime],[]])assert.throws(()=>zendFinArchives([{...rows[0],requires: wrong},...rows.slice(1)],settings));
}
});
test("red sibling is allowed only when the selected builds and both uploads succeeded",()=>{
	const steps=[],step=(name,conclusion="success")=>steps.push({name,status: "completed",conclusion});
	for(const n of ["Check out verifier","Check out the immutable candidate","Check frozen signature inputs and install build prerequisites","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available","Verify that the shared PHP-Wasm runtime is ready"])step(n);
	step("Check out the exact Lean runtime sources for a cold build","skipped");step("Build the pinned shared wasm32 runtime when not restored","skipped");
	for(const id of ["defaults","dependent","specializations"])
{
		step("Run both clean "+id+" builds in Node and Chromium",id==="defaults"?"failure":"success");
		for(const r of ["ordinary-source","reviewed-ir"])step("Retain "+id+" "+r+" releases and both original installations",id==="defaults"?"skipped":"success");
}
	const job={steps,conclusion: "failure"};assert.deepEqual(checkZendSignatureSteps(job,"dependent"),["dependent","specializations"]);
	assert.throws(()=>checkZendSignatureSteps(job,"defaults"));
	for(const n of ["Run both clean dependent builds in Node and Chromium","Retain dependent reviewed-ir releases and both original installations","Check out the immutable candidate"])
{
		const bad=structuredClone(job);bad.steps.find(s=>s.name===n).conclusion="skipped";assert.throws(()=>checkZendSignatureSteps(bad,"dependent"));
}
	assert.throws(()=>checkZendSignatureSteps({...job,steps: [...steps,{name: "Unexpected error",status: "completed",conclusion: "failure"}]},"dependent"));
	const retry=structuredClone(job);retry.conclusion="success";
	for(const step of retry.steps)if(step.name.startsWith("Run both clean ")||step.name.startsWith("Retain "))step.conclusion=step.name.includes(" defaults ")?"success":"skipped";
	assert.deepEqual(checkZendSignatureSteps(retry,"defaults",zendProducerFor("defaults").attempted),["defaults"]);
	assert.throws(()=>checkZendSignatureSteps(retry,"specializations",zendProducerFor("defaults").attempted));
	assert.notEqual(zendProducerFor("defaults").verifier,zendProducerFor("dependent").verifier);
});
test("do not exchange the original and boundary caller or their evidence records",()=>{
	const src=Buffer.from("first"),bounds=Buffer.from("second"),inputs={client: {"php-wasm": src},bounds: {"php-wasm": bounds}},archives={api: "A"};
	const row=(id,b)=>({id,source: sha256(b),record: sha256(id),executions: zendFinTuples.map(at=>({at,observation: {output: composerSignatures.dependent[id],word_bits: 32,php: "8.4.1"}}))});
	const client={archives,rows: [row("original",src),row("boundary",bounds)]};checkZendSignatureClient("dependent",inputs,client,archives);
	for(const mutate of [c=>c.rows.reverse(),c=>{c.rows[1].record=c.rows[0].record;},c=>{c.rows[0].source=c.rows[1].source;},c=>c.rows[0].executions.pop()])
{
		const bad=structuredClone(client);mutate(bad);assert.throws(()=>checkZendSignatureClient("dependent",inputs,bad,archives));
}
});
for(const id of Object.keys(zendSignaturePins))
{
	test(id+" requires the actual output in every wasm32 mode, realm, loading order and installation",()=>{
		const spec=composerSignatures[id],p=zendSignatureProjection[id];
		const [embedded,composer]=["embedded","composer"].map(r=>JSON.parse(zendSignatureRequest(id,r)));
		assert.deepEqual([embedded.autoload,composer.autoload],["vendor/"+p.composer+"/bootstrap.php","vendor/autoload.php"]);
		assert.deepEqual(embedded.operations,{probe: p.probe});assert.equal(embedded.module,p.namespace);assert.throws(()=>zendSignatureRequest(id,"native"));
		for(const which of ["original","boundary"])
{
			const rows=zendFinTuples.map(at=>({at,observation: {php: "8.4.1",word_bits: 32,output: spec[which]}}));
			checkZendSignatureExecutions(id,which,rows);
			for(const mutate of [xs=>xs.pop(),xs=>{xs[0].at=xs[1].at;},xs=>{xs[1].observation.output="";},xs=>{xs[0].observation.word_bits=64;}])
{
				const wrong=structuredClone(rows);mutate(wrong);assert.throws(()=>checkZendSignatureExecutions(id,which,wrong));
}
}
	});
	const cwd=process.env.LEAN_BRIDGE_ZEND_SIGNATURE_INPUT;
	if(cwd)test(id+" reconstructs both frozen wasm32 author trees, reviewed signature, and real PHP clients",async t=>{
		const input=await zendSignatureInputs(cwd,id),pin=zendSignaturePins[id],root=await mkdtemp(join(tmpdir(),"lb-zend-signature-test-"));t.after(()=>rm(root,{recursive: true,force: true}));
		assert.equal(sha256(canonicalJson(input.sources)),pin.sources);assert.equal(sha256(canonicalJson(input.review)),pin.reviewSha);composerDeclarations(id,input.review);
		const {inspectLeanProject}=await input.load("src/analyze/lean-project.mjs");
		for(const [r,tree] of Object.entries(pin.trees))
{const dir=join(root,r);await input.configure(dir,r);assert.equal((await inspectLeanProject(dir)).sourceTreeSha256,tree);}
		for(const b of [input.client["php-wasm"],input.bounds["php-wasm"]])for(const m of ["weak","strict"])
{
			const code=wrapSignaturePhp(b,m);assert.ok(code.includes(b.toString().split("require 'vendor/autoload.php';\n")[1]));
			execFileSync("php",["-n","-l"],{input: code});
}
	});
}
test("the PHP wrapper changes only strictness, autoload and output transport",()=>{
	const body="echo \"actual check output\\n\";\n",src="<?php\ndeclare(strict_types=0);\nrequire 'vendor/autoload.php';\n"+body;
	const weak=wrapSignaturePhp(src,"weak");assert.ok(weak.includes(body));assert.ok(!weak.includes("vendor/autoload.php"));
	assert.equal(wrapSignaturePhp(src,"strict"),weak.replace("strict_types=0","strict_types=1"));
	assert.throws(()=>wrapSignaturePhp(src.replace("require ","include "),"weak"));assert.throws(()=>wrapSignaturePhp(src,"mock"));
});

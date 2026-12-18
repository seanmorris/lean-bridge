/** @file Distinguish which party supplies a checked callback value and which type carries the field bound. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {languageFinContract,finLanguageTrees,finBoundaryOutput} from "../../scripts/lib/candidate-language-fin.mjs";
import {checkLanguageFinTrace} from "../../scripts/lib/candidate-language-fin-replay.mjs";
import {checkFinVendor} from "../../scripts/lib/candidate-language-fin-archives.mjs";
import {addLanguageFinCells} from "../../scripts/lib/candidate-language-fin-cells.mjs";
import {optionRepliesReview,optionReplyContract,optionReplyTrees} from "../../scripts/lib/candidate-fin-option-replies.mjs";
import {finReplayLane} from "../../scripts/lib/candidate-fin-replay-lanes.mjs";
import {addOptionFinCells} from "../../scripts/lib/candidate-option-fin-cells.mjs";
import {callbackFinReviewedIr} from "./callback-fin-fixture.mjs";
import {reviewedCallbackFinReview} from "./reviewed-callback-fin-fixture.mjs";

test("a leased Lean result is not a host-produced bounded reply",()=>{
	const model=callbackFinReviewedIr(),result=languageFinContract(model);
	assert.equal(sha256(canonicalJson(model)),"4dba9813f6b740b40b95f1c7bfb2dd2ed46d8db64eba4d200011424dd70c4c67");
	assert.deepEqual(result.positions,["callback-parameter","callback-result","field"]);
	assert.throws(()=>languageFinContract(reviewedCallbackFinReview({hostReply: true})));
	for(const change of [
		v=>{v.types.find(t=>t.id===result.counter).source.extensions["lean-lang.org/refinements"].result=null;}
		, v=>{v.types.find(t=>t.id===result.visit).source.extensions["lean-lang.org/refinements"].parameters[0].bound="10";}
		, v=>{v.types.find(t=>t.id===result.tile).source.extensions["lean-lang.org/nominal-refinements"].fields.reverse();}
		, v=>{v.declarations.find(d=>d.name==="scaler").result.ownership="borrow";}
	]){
		const bad=structuredClone(model);change(bad);assert.throws(()=>languageFinContract(bad));
	}
});
test("the ordinary and reviewed author tree pins come from the original package receipts",()=>{
	for(const [route,pin] of Object.entries(finLanguageTrees))
	{
		const base="docs/evidence/callback-fin-native-hosts-hosted-20261028/hosted/output/languages/callback-fin-languages-ci/evidence/";
		const receipt=JSON.parse(execFileSync("git",["show","226b7fe8:"+base+route+"/handoff/package-set-receipt.json"]));
		assert.equal(receipt.source.treeSha256,pin);assert.deepEqual(receipt.packages.map(p=>p.target),["cargo","pypi","rubygems"]);
	}
});
test("the public output must cover the original host and all boundaries twice on the specified floor",()=>{
	const id=s=>sha256(s),expected={archive: id("wheel"),source: id("original"),bounds: id("boundaries"),inner: id("embedded"),version: "3.11.18"};
	const trace={...expected,interpreter: id("binary"),baseline: id("venv"),observations: [false,true].map(relocated=>({relocated,outputs: ["callback-fin-language-ok:19\n",finBoundaryOutput]}))};
	checkLanguageFinTrace("python",trace,expected);
	for(const alter of [
		r=>{r.observations.pop();}
		, r=>{r.observations[1].relocated=false;}
		, r=>{r.observations[0].outputs.pop();}
		, r=>{r.archive=id("other");}
		, r=>{r.version="3.12.16";}
		, r=>{r.inner=id("wrong receipt");}
		, r=>{r.observations[1].outputs[1]=finBoundaryOutput.replace("10:2:2","10:2:0");}
	]){const v=structuredClone(trace);alter(v);assert.throws(()=>checkLanguageFinTrace("python",v,expected));}
});
test("source-free Rust must preserve both application binaries and its exact offline registry",()=>{
	const id=s=>sha256(s),expected={archive: id("crate"),source: id("client"),bounds: id("bounds"),registry: id("registry")};
	const trace={...expected,sourceRemoved: true,lock: id("app-lock"),executables: {consumer: id("first"),bounds: id("second")},observations: [false,true].map(relocated=>({relocated,outputs: ["callback-fin-language-ok:15\n",finBoundaryOutput]}))};
	checkLanguageFinTrace("rust",trace,expected);
	for(const alter of [v=>{v.sourceRemoved=false;},v=>{v.registry=id("other");},v=>{delete v.executables.bounds;},v=>{v.executables.bounds=v.executables.consumer;}])
	{const v=structuredClone(trace);alter(v);assert.throws(()=>checkLanguageFinTrace("rust",v,expected));}
});
test("the offline Cargo verifier opens the retained registry and checks its locked crate contents",async()=>{
	const ref="226b7fe8:docs/evidence/generic-subtype-rust-hosted-20261023/hosted/output/generic-subtype-rust-ci/ordinary/records/ordinary/full/";
	const blob=p=>execFileSync("git",["show",ref+p],{maxBuffer: 3<<20}),dir=await mkdtemp(join(tmpdir(),"lb-fin-registry-test-"));
	try
	{
		const lock=blob("package/Cargo.lock"),desc=blob("dependencies.json"),archive=blob("dependency-handoff/rust-dependencies.tar.gz");
		await writeFile(join(dir,"dependencies.json"),desc);await writeFile(join(dir,"rust-dependencies.tar.gz"),archive);
		const result=await checkFinVendor(dir,lock);assert.equal(result.lock,sha256(lock));assert.equal(result.archive,sha256(archive));assert.ok(result.files>result.packages);
		await assert.rejects(checkFinVendor(dir,Buffer.concat([lock,Buffer.from(" ")])));
	}
	finally
{await rm(dir,{recursive: true});}
});
test("the original receipt alone admits 12 distinct arguments and fields, not a host-produced reply",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",dir)),ledger=JSON.parse(read("ledger"));
	const rows=new Map();assert.equal(addLanguageFinCells(rows,ledger,read),12);
	assert.ok([...rows.keys()].every(k=>/^(ruby|python|rust)\/fin\/(ordinary-source|reviewed-ir)\/(field|callback-parameter)$/u.test(k)));
	const collision=new Map([[rows.keys().next().value,{evidence: "another run"}]]);assert.throws(()=>addLanguageFinCells(collision,ledger,read));assert.equal(collision.size,1);
	for(const mutate of [r=>{r.routes[1].runs.python.shift();},r=>{r.routes[0].runs.rust.sourceRemoved=false;},r=>{r.routes[0].contract.positions.push("parameter");},r=>{r.routes[1].runs.ruby.archive=r.routes[0].runs.ruby.archive;},r=>{r.hosted.uploads.reviewed=r.hosted.uploads.ordinary;},r=>{r.log="0".repeat(64);},r=>{r.routes[1].runs.python[1].observations[1].outputs.pop();}])
	{
		const data=JSON.parse(read("language-fin"));mutate(data);const raw=Buffer.from(canonicalJson(data)),m=new Map();
		const edited={...ledger,languageFin: {...ledger.languageFin,sha256: sha256(raw)}};
		assert.throws(()=>addLanguageFinCells(m,edited,n=>n==="language-fin"?raw:read(n)));assert.equal(m.size,0);
	}
});
test("Fin callback-result credit needs both producers, active invalid replies and recovery after relocation",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",dir)),ledger=JSON.parse(read("ledger"));
	const rows=new Map();assert.equal(addOptionFinCells(rows,ledger,read),6);
	assert.ok([...rows.keys()].every(k=>/^(ruby|python|rust)\/fin\/(ordinary-source|reviewed-ir)\/callback-result$/u.test(k)));
	assert.throws(()=>addOptionFinCells(new Map(),{...ledger,languageFin: null},read));
	const collision=new Map([[Array.from(rows.keys()).at(-1),{}]]);assert.throws(()=>addOptionFinCells(collision,ledger,read));assert.equal(collision.size,1);
	for(const change of [r=>{r.routes[0].runs.rust.sourceRemoved=false;},r=>{r.routes[1].contract.calls.none0.bound="1";},r=>{r.routes[1].runs.python.pop();},r=>{r.routes[0].runs.python[0].observations[1].outputs.pop();},r=>{r.hosted.uploads.reviewed=r.hosted.uploads.ordinary;},r=>{r.routes[1].runs.ruby.archive=r.routes[0].runs.ruby.archive;}])
	{
		const r=JSON.parse(read("option-fin"));change(r);const bytes=Buffer.from(canonicalJson(r)),pin={...ledger.optionFin,sha256: sha256(bytes)},map=new Map();
		assert.throws(()=>addOptionFinCells(map,{...ledger,optionFin: pin},n=>n==="option-fin"?bytes:read(n)));assert.equal(map.size,0);
	}
});
test("the independently reviewed application reply is optional, bounded and borrowed on both compiler routes",()=>{
	const evidence=new URL("../../docs/evidence/candidate-226b7fe8/language-fin-option-preflight.json",import.meta.url);
	const bytes=readFileSync(evidence),r=JSON.parse(bytes);assert.equal(sha256(bytes),"7e0c44d120a4431851f0499f5fc76bd1029e78740c21ffc8f00991fa07bc7ef9");
	const ir=optionRepliesReview(),contract=optionReplyContract(ir);assert.equal(sha256(canonicalJson(ir)),r.review);assert.equal(contract.direction,"application-to-lean");
	assert.deepEqual(r.routes.map(v=>[v.route,v.sourceTree]),Object.entries(optionReplyTrees));
	for(const entry of r.routes) for(const [name,decision] of Object.entries(contract.calls))
		assert.deepEqual(entry.checks["FinReplies."+name],{kind: "option",arguments: [{kind: "fin",bound: decision.bound}]});
	for(const mutate of [
		m=>{m.declarations[0].parameters[0].ownership="lease";}
		, m=>{m.types.find(t=>t.id===contract.calls.none0.callback).source.extensions["lean-lang.org/refinements"].result.arguments[0].bound="1";}
		, m=>{m.types.find(t=>t.id===contract.calls.wide.callback).callable.result.type={kind: "primitive",name: "nat"};}
		, m=>{m.declarations.find(d=>d.name==="twice").parameters.pop();}
	]){const m=structuredClone(ir);mutate(m);assert.throws(()=>optionReplyContract(m));}
});
test("Lean-produced results cannot substitute for application-supplied replies, even with a real installed trace",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),r=JSON.parse(readFileSync(new URL("language-fin.json",dir)));
	const trace=r.routes[0].runs.python[0],lane=finReplayLane("option-fin");assert.throws(()=>finReplayLane("constructor"));
	checkLanguageFinTrace("python",trace,trace);assert.throws(()=>checkLanguageFinTrace("python",trace,trace,"option-fin"));
	const edited=structuredClone(trace);for(const o of edited.observations) o.outputs=lane.expected("python");
	checkLanguageFinTrace("python",edited,trace,"option-fin");edited.observations[1].outputs[1]="option-fin-bounds:6-refused\n";
	assert.throws(()=>checkLanguageFinTrace("python",edited,trace,"option-fin"));
});

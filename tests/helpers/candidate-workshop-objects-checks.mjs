/** @file Reject fake identity evidence and a current author build being used as its own review. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifyWorkshopRuntime} from "../../scripts/lib/candidate-workshop-handoff.mjs";
import {addWorkshopObjectCells} from "../../scripts/lib/candidate-workshop-cells.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkWorkshopObjectsBrowser,workshopObjectContract,workshopReview} from "../../scripts/lib/candidate-workshop-objects.mjs";

const blob=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
const source=readFileSync(new URL("../fixtures/candidate-npm-consumers/workshop-callbacks.binding-ir.json",import.meta.url));
const report=r=>JSON.parse(blob("docs/evidence/javascript-host-object-positions-20261126/"+r+".json"));
test("historical object comparisons or a different callback producer do not qualify the candidate",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),l=JSON.parse(read("ledger")),m=new Map();
	assert.equal(addWorkshopObjectCells(m,{...l,npmWorkshopObjects: null},()=>assert.fail("read unpinned receipt")),0);
	assert.throws(()=>addWorkshopObjectCells(m,{...l,npmWorkshopObjects: l.npmApplicationCallbacks},()=>read("npm-application-callbacks")));assert.equal(m.size,0);
});
test("a changed helper or extra runtime member invalidates a threaded release",()=>{
	const metadata={name: "@lean-bridge/runtime",leanBridge: {profile: "javascript-wasm-threaded-task-v1",sharedRuntime: true}};
	const body=Buffer.from("runtime member"),identity=Buffer.from(canonicalJson({schemaVersion: 1,metadata,files: [{path: "helper.mjs",sha256: sha256(body)}]}));
	const id=sha256(identity),rt={version: "0.0.0-task1.r"+id};
	const pkg=Buffer.from(canonicalJson({...metadata,...rt,leanBridge: {...metadata.leanBridge,runtimeIdentity: id}}));
	const original=new Map([["helper.mjs",body],["runtime-identity.json",identity],["package.json",pkg]]);
	assert.equal(verifyWorkshopRuntime(original,rt),id);
	for(const edit of [m=>m.set("helper.mjs",Buffer.from("different")),m=>m.set("extra.mjs",body),m=>m.delete("helper.mjs"),m=>m.set("package.json",body)])
	{const bad=new Map(original);edit(bad);assert.throws(()=>verifyWorkshopRuntime(bad,rt));}
	assert.throws(()=>verifyWorkshopRuntime(original,{version: "1.0.0"}));
});
test("the candidate Workshop receipt qualifies four crossings but not a field or an owned Lean resource",()=>{
	const name="npm-workshop-objects",read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
	const exact=new Map();assert.equal(addWorkshopObjectCells(exact,ledger,read),40);
	assert.ok([...exact.keys()].every(k=>k.includes("/host-object/") && !k.endsWith("/field")));assert.throws(()=>addWorkshopObjectCells(exact,ledger,read));
	for(const edit of [
		r=>{r.rows[1].engines.webkit.observations.worker.drained=false;}
		, r=>{r.rows[0].replay.relocated=false;}
		, r=>{r.rows[0].contract.placements.push("host-object/field");}
		, r=>{r.rows[1].sourceTree=r.rows[0].sourceTree;}
		, r=>{r.rows[1].replay.node.visits=1;}
		, r=>{r.log=r.comparison;}
	]){
		const r=JSON.parse(read(name));edit(r);const b=canonicalJson(r),pin={...ledger.npmWorkshopObjects,sha256: sha256(b)},out=new Map();
		assert.throws(()=>addWorkshopObjectCells(out,{...ledger,npmWorkshopObjects: pin},()=>b));assert.equal(out.size,0);
	}
});
test("the Workshop author review is fixed before a candidate build and agrees with the recorded original",()=>{
	const retained=JSON.parse(blob("docs/evidence/javascript-threaded-host-callbacks-20261124.json"));
	assert.equal(sha256(source),workshopReview);assert.equal(report("reviewed").reviewed,workshopReview);
	for(const r of ["ordinary","reviewed"]) assert.equal(report(r).receiptSha256,retained.packages[r].receiptSha256);
	assert.equal(report("ordinary").reviewed,null);
	const ir=JSON.parse(source),facts=workshopObjectContract(ir);
	assert.deepEqual(facts.placements,["host-object/parameter","host-object/result","host-object/callback-parameter","host-object/callback-result"]);
	for(const edit of [
		x=>{x.types.find(t=>t.id===facts.hostObject).host=null;}
		, x=>{x.types.find(t=>t.id===facts.hostObject).host.targets=["python"];}
		, x=>{x.types.find(t=>t.id===facts.callback).callable.result.type={kind: "primitive",name: "uint32"};}
		, x=>{x.types.find(t=>t.id===facts.callback).callable.parameters[0].ownership="copy";}
		, x=>{x.declarations.find(d=>d.name==="identity").result.lifetime.scope="call";}
	]){
		const bad=structuredClone(ir);edit(bad);assert.throws(()=>workshopObjectContract(bad));
	}
});
test("a worker that lost the original reply or failed to drain is not evidence",()=>{
	for(const r of ["ordinary","reviewed"])
	{
		const b=report(r).browser;checkWorkshopObjectsBrowser(b);
		for(const edit of [x=>{x.worker.levels=[9,7];},x=>{x.react.visits=1;},x=>{x.page.drained=false;},x=>{delete x.worker;}])
		{const bad=structuredClone(b);edit(bad);assert.throws(()=>checkWorkshopObjectsBrowser(bad));}
	}
});

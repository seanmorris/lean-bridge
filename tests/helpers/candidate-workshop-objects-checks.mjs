/** @file Reject fake identity evidence and a current author build being used as its own review. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkWorkshopObjectsBrowser,workshopObjectContract,workshopReview} from "../../scripts/lib/candidate-workshop-objects.mjs";

const blob=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
const source=readFileSync(new URL("../fixtures/candidate-npm-consumers/workshop-callbacks.binding-ir.json",import.meta.url));
const report=r=>JSON.parse(blob("docs/evidence/javascript-host-object-positions-20261126/"+r+".json"));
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

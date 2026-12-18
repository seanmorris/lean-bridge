/** @file Check the shared proof-only disposition and the repaired product's compact compiler receipt. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {directProofErasureProofs} from "./helpers/direct-proof-erasure-fixture.mjs";
import {controlNames,inspectProofControl,moduleName,proofControlReview,proofHash} from "../scripts/lib/successor-proof-control.mjs";
import {repairedProofControlPositions} from "../scripts/lib/repaired-proof-control.mjs";

const routes=()=>Object.fromEntries(["ordinary","reviewed"].map(route=>{
	const review=route==="reviewed",digest="f".repeat(64),[keep,proof]=controlNames;
	const request={exports: controlNames,exportModules: [moduleName]},toolchain="control",modules=[{name: moduleName}];
	const measured={snapshotSha256: digest,generatedSourcesSha256: null,leanCompilerSha256: digest,extractorSha256: digest};
	const context={request,toolchain,modules,...measured},e={...measured};
	if(review)
	{
		e.reviewedBindingIr={source: canonicalJson(proofControlReview())};
		context.reviewedBindingIrSha256=proofHash(e.reviewedBindingIr);
	}
	e.request={...request,metadata: {toolchain,modules,invocationIdentitySha256: proofHash(context)}};
	const omitted={identity: proof,selected: true,typeExpression: "True",projection: {status: "unsupported",reason: "proof-only",expression: "True"}};
	const accepted={identity: keep,selected: true,projection: {status: "supported",erasedProofs: directProofErasureProofs},theoremReferences: [keep+"_eq"]};
	e.metadata={modules: [{name: moduleName,declarations: [omitted,accepted]}],diagnostics: [{declaration: proof,code: "proof-only"}]};
	const id="lean:"+keep,adapterHints=[{declaration: proof,reason: "proof-only",required: true}];
	return [route,{elaboration: e,proposedExports: [id],bindingIr: {document: {declarations: [{id}]}},adapterHints,sourceTreeSha256: proofHash(route)}];
}));
test("proof control requires a fresh refusal, a surviving good export and a separately authenticated review",()=>{
	const valid=routes(),ids=inspectProofControl(valid);assert.equal(new Set(ids).size,34);
	for(const id of ids)assert.match(id,/\/proof\/(ordinary-source|reviewed-ir)\/result$/u);
	for(const change of [
		r=>{r.ordinary.elaboration.metadata.modules[0].declarations[0].selected=false;}
		, r=>{r.ordinary.elaboration.metadata.diagnostics=[];}
		, r=>{r.reviewed.bindingIr.document.declarations.push({id: "lean:"+controlNames[1]});}
		, r=>{r.reviewed.elaboration.reviewedBindingIr.source="{}";}
		, r=>{r.reviewed.elaboration.request.metadata.invocationIdentitySha256="0".repeat(64);}
		, r=>{r.reviewed.adapterHints=[];}
		, r=>{r.ordinary.proposedExports=[];}
	]) {
		const altered=structuredClone(valid);change(altered);assert.throws(()=>inspectProofControl(altered),assert.AssertionError);
	}
});
test("the repaired compiler control cannot credit an installed call or omit either fresh report",()=>{
	const load=path=>{
		try
		{return readFileSync(new URL("../"+path,import.meta.url));}
		catch(e)
		{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path]);}
	};
	const ref=load("docs/evidence/successor-c601940/proof-refusal-control-hosted.json");
	const r=JSON.parse(load("docs/evidence/package-repair-f3376a0/proof-refusal-control.json"));
	assert.equal(repairedProofControlPositions(r,ref).length,34);
	for(const change of [v=>v.passes.pop(),v=>{v.installedCalls=34;},v=>{v.passes[1].ordinary=v.passes[1].reviewed;},v=>{v.historical.matchingReports.reviewed=false;},v=>{v.binarySha256=v.historical.receipt;}])
{
		const bad=structuredClone(r);change(bad);assert.throws(()=>repairedProofControlPositions(bad,ref));
}
});

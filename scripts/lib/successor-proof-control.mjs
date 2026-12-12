/** @file Classify fresh compiler refusals, never as installed-host executions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directProofErasureReview,directProofErasureProofs,directProofErasureProfiles} from "../../tests/helpers/direct-proof-erasure-fixture.mjs";
import {corpusReviewedIr} from "../../tests/helpers/type-corpus-reviewed-ir.mjs";
import {validateElaboratedMetadata} from "../../src/analyze/elaborated-metadata.mjs";

export const proofProduct="c601940973e36c37c08b118f29538180f435b2ae",moduleName="DirectProofErasure";
const proof=moduleName+".proofValue",keep=moduleName+".keep";
export const controlNames=[keep,proof];
/**
 * Compute the digest logged by the compiler-control producer.
 *
 * @param x - Canonical JSON input.
 */
export const proofHash=x=>sha256(canonicalJson(x));
/**
 * Verify a compiler report against the inputs at the exact product commit, including the
 * generated reviewed interface or ordinary export selection. No backend package exists here.
 *
 * @param r - Fresh Lean report.
 * @param route - Ordinary or reviewed authoring.
 * @param blob - Read a tracked file at the product under review.
 */
export function checkProofControlInputs(r,route,blob)
{
	assert.ok(["ordinary","reviewed"].includes(route));
	const e=r.elaboration;validateElaboratedMetadata(e.metadata,e.request);
	assert.equal(e.extractorSha256,sha256(blob("src/analyze/NativeExports.lean")));
	assert.equal(e.request.metadata.toolchain,"leanprover/lean4:v4.32.2");
	const config={schemaVersion: 1,modules: [moduleName],...route==="ordinary"?{exports: controlNames}:{}};
	const expected=Object.fromEntries(["DirectProofErasure.lean","lakefile.toml","lean-toolchain","LICENSE","package.json"].map(f=>[f,sha256(blob("tests/fixtures/onboarding/direct-proof-erasure/"+f))]));
	expected["lean-bridge.exports.json"]=proofHash(config);
	if(route==="reviewed")expected["api.binding-ir.json"]=proofHash(proofControlReview());
	assert.deepEqual(Object.fromEntries(r.inputs.map(i=>[i.path,i.sha256])),expected);assert.equal(r.inputs.length,Object.keys(expected).length);
	assert.deepEqual(e.request.metadata.modules.map(m=>[m.name,m.sourceSha256]),[[moduleName,expected[moduleName+".lean"]]]);
}
/** Ask for a real return value from a proof alongside a legitimate runtime export. */
export function proofControlReview()
{
	const document=directProofErasureReview();
	document.declarations.push(...corpusReviewedIr({id: document.component.name},[{name: proof,parameters: [],result: "uint32"}]).declarations);
	return document;
}
/**
 * Compare actual Lean metadata with the downstream-visible declarations for each route.
 *
 * @param routes - Original ordinary and reviewed compiler analyses.
 */
export function inspectProofControl(routes)
{
	assert.deepEqual(Object.keys(routes).sort(),["ordinary","reviewed"]);
	for(const [route,r] of Object.entries(routes))
	{
		const e=r.elaboration,review=route==="reviewed";
		assert.deepEqual(e.request.exports,controlNames);assert.deepEqual(e.request.exportModules,[moduleName]);
		assert.equal(e.reviewedBindingIr?.source,review?canonicalJson(proofControlReview()):undefined);
		const {metadata,...request}=e.request;
		const context={request,toolchain: metadata.toolchain,snapshotSha256: e.snapshotSha256,generatedSourcesSha256: e.generatedSourcesSha256,leanCompilerSha256: e.leanCompilerSha256,extractorSha256: e.extractorSha256,modules: metadata.modules};
		if(review)context.reviewedBindingIrSha256=proofHash(e.reviewedBindingIr);
		assert.equal(metadata.invocationIdentitySha256,proofHash(context));
		const declarations=e.metadata.modules.find(m=>m.name===moduleName).declarations;
		const omitted=declarations.find(d=>d.identity===proof),kept=declarations.find(d=>d.identity===keep);
		assert.equal(omitted.selected,true);assert.equal(omitted.typeExpression,"True");
		assert.deepEqual(omitted.projection,{status: "unsupported",reason: "proof-only",expression: "True"});
		assert.deepEqual(e.metadata.diagnostics.map(d=>[d.declaration,d.code]),[[proof,"proof-only"]]);
		assert.equal(kept.selected,true);assert.equal(kept.projection.status,"supported");assert.deepEqual(kept.projection.erasedProofs,directProofErasureProofs);
		assert.deepEqual(kept.theoremReferences,[keep+"_eq"]);
		assert.deepEqual(r.proposedExports,["lean:"+keep]);assert.deepEqual(r.bindingIr.document.declarations.map(d=>d.id),r.proposedExports);
		assert.deepEqual(r.adapterHints.map(h=>[h.declaration,h.reason,h.required]),[[proof,"proof-only",true]]);
	}
	const a=routes.ordinary.elaboration,b=routes.reviewed.elaboration;
	for(const k of ["leanCompilerSha256","extractorSha256"])
	{assert.match(a[k],/^[a-f0-9]{64}$/u);assert.equal(a[k],b[k]);}
	assert.notEqual(routes.ordinary.sourceTreeSha256,routes.reviewed.sourceTreeSha256);
	return directProofErasureProfiles.flatMap(h=>["ordinary-source","reviewed-ir"].map(p=>[h,"proof",p,"result"].join("/"))).sort();
}

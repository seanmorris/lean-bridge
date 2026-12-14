/** @file Restore the two independently authenticated Perl callback contracts and their distinct original compiled models. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {managedCallbackFinContract,managedCallbackSubtypeContract} from "./candidate-managed-callback-fin.mjs";
import {perlCheckedKinds,perlCheckedRoutes,perlCheckedOriginalPins} from "./perl-checked-original.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlCheckedContractsHash="c249b30bf7c0d73929808734f0c28a250d3d6fd4ca9d1e341973f0bc7b73845d";
/** Read archive-derived, independently checked source/configuration/model identities; no compiler executes here. */
export function perlCheckedContracts()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-checked/contracts.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),perlCheckedContractsHash);assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.schemaVersion,1);assert.deepEqual(Object.keys(r.suites).sort(),perlCheckedKinds);for(const kind of perlCheckedKinds)assert.equal(r.suites[kind].authority,perlCheckedOriginalPins[kind].hash);return r.suites;
}
/**
 * Read the original independently authored review, never generate it from an ordinary compiler result.
 *
 * @param kind - Fin fields/arguments or positive Subtype callbacks.
 */
export function perlCheckedReview(kind)
{
	assert.ok(perlCheckedKinds.includes(kind));const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-checked/"+kind+".binding-ir.json",import.meta.url)),ir=JSON.parse(raw),spec=perlCheckedContracts()[kind];assert.equal(sha256(raw),spec.releases.reviewed.review);assert.equal(raw.toString(),canonicalJson(ir));assert.deepEqual((kind==="fin"?managedCallbackFinContract:managedCallbackSubtypeContract)(ir),spec.contract);return ir;
}
/**
 * Preserve the exact source-derived native model and directional refinement choices for this author.
 *
 * @param model - Actual compiled model reopened from the shipped archive.
 * @param kind - Required callback family.
 * @param route - Ordinary or independently reviewed author.
 */
export function checkPerlCheckedModel(model,kind,route)
{
	assert.ok(perlCheckedKinds.includes(kind)&&perlCheckedRoutes.includes(route));const spec=perlCheckedContracts()[kind],pin=spec.releases[route],author=spec.authors[route],si=model.sourceIdentity;assert.equal(hash(model),pin.model);assert.deepEqual([model.profile,model.schemaVersion,model.moduleName],["native-library-v1",pin.schema,"LeanBridge::"+(kind==="fin"?"ReviewedCallbacks":"CallbackSubtypes")]);assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSha256,si.reviewedBindingIr?.sourceSha256??null],[author.tree,author.configuration,author.review]);assert.equal(sha256(si.exportConfigurationSource),pin.configuration);assert.equal(si.lakeDependencies,undefined,"Preserve the original lock-absent invocation");assert.equal(model.bindingIrSha256,pin.original.binding);assert.equal(hashBindingIr(model.bindingIr),pin.original.binding);assert.equal(reviewedContractDifference(perlCheckedReview(kind),model.bindingIr),null);assert.deepEqual(si.modules.map(m=>m.source.sha256),[author.source]);return model;
}

/** @file Distinguish the three native PHP signature contracts. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {sha256} from "../../src/capsule/node.mjs";
import {strictFinPhp} from "../../scripts/lib/candidate-php-direct-fin.mjs";
import {composerSignatures,composerDeclarations,composerObservations} from "../../scripts/lib/candidate-composer-signatures.mjs";
import {optionalParameterReview} from "./optional-parameter-fixture.mjs";
import {dependentFinReviewedIr} from "./managed-dependent-fin.mjs";
import {reviewedNativeSpecializationIr} from "./reviewed-native-specialization-fixture.mjs";

test("the three PHP projects describe different public contracts",()=>{
	const def=optionalParameterReview(),dep=dependentFinReviewedIr(),spec=reviewedNativeSpecializationIr();
	composerDeclarations("defaults",def);composerDeclarations("dependent",dep);composerDeclarations("specializations",spec);
	def.declarations.find(d=>d.name==="present").parameters[0].default={kind: "option-none"};
	const refinement=dep.declarations.find(d=>d.name==="label").source.extensions["lean-lang.org/refinements"];refinement.parameters[2].parameter=0;
	const selected=spec.declarations.find(d=>d.name==="chooseWord").source.extensions["lean-lang.org/specialization"];selected.application=selected.application.replace("instInhabitedUInt32_specialized","instInhabitedUInt32");
	for(const [suite,ir] of [["defaults",def],["dependent",dep],["specializations",spec]])assert.throws(()=>composerDeclarations(suite,ir));
});
test("neither the original nor the boundary caller can stand in for the relocated strict PHP application",()=>{
	for(const [id,s] of Object.entries(composerSignatures))
{
		const get=f=>readFileSync(new URL("../../tests/fixtures/"+f,import.meta.url)),a=get(s.client),b=get("candidate-php-signatures/"+id+".php");
		const inputs={client: {"php-native": a},bounds: {"php-native": b}};
		const observations=[["original",a,s.original],["boundary",b,s.boundary]].map(([id,bytes,out])=>({id,source: sha256(bytes),strict: sha256(strictFinPhp(bytes)),cold: {weak: out,strict: out},relocated: {weak: out,strict: out}}));
		const run={archive: "a".repeat(64),observations};composerObservations(id,inputs,"php-native",run);
		for(const change of [c=>{c.observations.reverse();},c=>{c.observations[1].relocated.strict=s.original;},c=>{c.observations[0].strict=c.observations[0].source;}])
{
			const bad=structuredClone(run);change(bad);assert.throws(()=>composerObservations(id,inputs,"php-native",bad));
}
}
});

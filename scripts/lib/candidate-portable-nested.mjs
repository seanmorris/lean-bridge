/** @file Distinguish standalone proof-field erasure from an erased proof inside a callback. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {nestedCheckedRecordConfiguration,nestedCheckedRecordName,nestedCheckedRecordReview} from "../../tests/helpers/nested-checked-record-fixture.mjs";
import {nestedFinField,nestedFieldLean} from "./candidate-nested-fin-field.mjs";

export const nestedPortableHosts={python: ["py","pypi"],ruby: ["rb","rubygems"],rust: ["rs","cargo"]};
export const nestedPortableModes=["full","result-only"];
export const nestedPortablePaths=["ordinary","reviewed"];
export const nestedPortableSources="30047af1b6766f4d025058a737265102bcb5fb915c4db3c2019ba0f4329875e8";
export const nestedPortableReviews={full: "b0248d93b1a3285cade075a4abaae2ad94f6b10e4c7a88bfc68f812de13cc3c0","result-only": "ed9473d92c605f378c8b1af7bb07a6b450d824aadfcf67935f4d65fbf956c9a0"};
export const nestedPortableTrees={
	ordinary: {full: "526d5a50e7b16878068f3ac013df8526cb59735966e68a5557e4de9c5f7cfedb","result-only": "992e3f25ab819f2e398b19364c784c567e2d1801a897981c050a69d240351e13"}
	, reviewed: {full: "96baf9d299cff6043d48e2a275b1b7b6cee5c3e4d9a492b6fe623eab145a5ba4","result-only": "57796ceea863479e97476a2710df2dbf51014c5f1f8c76c080d6715ea7c4ed39"}
};
/**
 * Use exactly the independently written review, including the restricted output-only interface.
 *
 * @param route - Original author route.
 * @param mode - Full contract or its standalone output-only subset.
 */
export function portableNestedAuthor(route,mode)
{
	assert.ok(nestedPortablePaths.includes(route) && nestedPortableModes.includes(mode));
	const cfg=nestedCheckedRecordConfiguration(route,["c"],mode),review=nestedCheckedRecordReview(mode);
	const targets=Object.fromEntries(Object.values(nestedPortableHosts).map(([,t])=>[t,{name: nestedCheckedRecordName,version: "1.0.0"}]));
	return {config: {...cfg,targets},review};
}

/**
 * Authenticate the Lean proof, its absence from the copied payload and the public constructor choices.
 *
 * @param ir - Binding read from the package (the independent review alone cannot earn credit).
 * @param mode - The exact selection that produced the installed package.
 * @param lean - Source file named by the compiled model.
 */
export function portableNestedContract(ir,mode,lean)
{
	assert.ok(nestedPortableModes.includes(mode));assert.equal(sha256(lean),nestedFieldLean);
	assert.equal(reviewedContractDifference(nestedCheckedRecordReview(mode),ir),null);
	assert.ok(lean.toString().includes("structure Packet where\n  digit : Fin 10\n  word : Word\n  linked : digit.val ≤ word.val"));
	const id="lean:NestedCheckedRecords.Packet",packet=ir.types.find(t=>t.id===id);
	assert.deepEqual([packet.kind,packet.representation,packet.fields.map(f=>f.name),packet.source.extensions["lean-lang.org/erased-proofs"].fields],["record","copied",["digit","word"],["linked"]]);
	const positions=["checked-record/result"],definitions=ir.declarations.map(d=>d.id);
	if(mode==="result-only")assert.deepEqual(definitions.sort(),["lean:NestedCheckedRecords.produceArray","lean:NestedCheckedRecords.produceOption"]);
	else
	{
		nestedFinField(ir);const holder=ir.types.find(t=>t.id==="lean:NestedCheckedRecords.Holder");assert.deepEqual(holder.fields.find(f=>f.name==="packet").type,{kind: "named",id});
		const entry=ir.declarations.find(d=>d.id==="lean:NestedCheckedRecords.inHolder");assert.deepEqual(entry.parameters[0].type,{kind: "named",id: holder.id});
		positions.push("checked-record/parameter","checked-record/field","fin/field","proof/field");
	}
	return {record: id,erased: "linked",payload: ["digit","word"],positions};
}

/** @file Authenticate a recursive tree on four call boundaries and distinguish two nested alias callbacks. */
import assert from "node:assert/strict";
import {nestedAliasCallbacks} from "./candidate-nested-alias.mjs";

export const recursivePortableHosts={python: ["py","pypi"],ruby: ["rb","rubygems"],rust: ["rs","cargo"]};
export const recursivePortableSources="ade13e5eb924e1e5337f314b4d2c5677d0a8ea5ef1a222f5f0c7d2fdccb9cf80";
export const recursivePortableReview="c7a1d9cafa867da2e298c9a42b4c351790d7f1c118fc5c51507ce95aa3f8d72d";
export const recursivePortableTrees={ordinary: "2cf5cae6e2561aaca951b16ffcef05063a473e99033661085d9e61e82ff62d4e",reviewed: "cfc782d7adf870cef8c7c52b064847319c251b78049addda719b436c48ca19fa"};
export const recursiveBoundary=[0n,(1n<<130n)+7n].map(n=>[n,n,n+1n].join(",")+"\n").join("");
export const recursiveResults={python: {checks: 925,calls: 720,rejected: 508},ruby: {checks: 379},rust: "recursive-rust-ok:2349\n"};
/**
 * Derive positions from the shipped bindings. The recursive variant's children do not by themselves prove a record field.
 *
 * @param ir - An independently authored review or the binding inside the delivered package.
 */
export function portableRecursiveContract(ir)
{
	const single=(xs,p)=>{const hits=xs.filter(p);assert.equal(hits.length,1);return hits[0];},tree={kind: "named",id: "lean:Structured.Tree"};
	const type=id=>single(ir.types,t=>t.id===id),decl=n=>single(ir.declarations,d=>d.id==="lean:Structured."+n);
	const t=type(tree.id);assert.equal(t.kind,"variant");assert.deepEqual(t.cases.map(k=>[k.name,k.fields.map(f=>[f.name,f.type])]),[
		["leaf",[["value",{kind: "primitive",name: "nat"}]]]
		, ["branch",[["children",{kind: "apply",constructor: "array",arguments: [tree]}]]]
	]);
	const d=decl("callRecursive");assert.deepEqual([d.parameters.length,d.parameters[0].type,d.result.type,d.parameters[1].ownership],[2,tree,tree,"borrow"]);
	const cb=type(d.parameters[1].type.id);assert.deepEqual([cb.kind,cb.callable.parameters.map(p=>p.type),cb.callable.result.type],["callback",[tree],tree]);
	return {tree: tree.id,borrowed: cb.id,recursive: ["parameter","result","callback-parameter","callback-result"],aliases: nestedAliasCallbacks(ir)};
}
/**
 * A documented floor and an extra interpreter do not create more ledger positions.
 *
 * @param host - Installed package consumer.
 * @param stdout - Unmodified output of the candidate's original application.
 */
export function checkPortableRecursiveResult(host,stdout)
{
	assert.ok(Object.hasOwn(recursiveResults,host));if(host==="rust")assert.equal(stdout,recursiveResults.rust);else assert.deepEqual(JSON.parse(stdout),recursiveResults[host]);
}

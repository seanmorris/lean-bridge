/** @file Distinguish omitted arguments from explicit managed defaults. */
import assert from "node:assert/strict";
import test from "node:test";
import {optionalParameterReview} from "./optional-parameter-fixture.mjs";
import {checkDefaultSites,checkManagedDefaultOutputs,rejectedDefaultSites} from "../../scripts/lib/candidate-managed-defaults.mjs";
test("an explicit option default is not omission, a changed Nat, or a required argument",()=>{
	const ir=optionalParameterReview();checkDefaultSites(ir,"value0");
	for(const edit of [p=>{p.optional=false;},p=>{p.name="arg0";},p=>{p.default={kind: "option-none"};},p=>{p.type={kind: "primitive",name: "nat"};}])
{
		const v=structuredClone(ir);edit(v.declarations.find(d=>d.source.declaration==="Defaults.present").parameters[0]);
		assert.throws(()=>checkDefaultSites(v,"value0"));
}
});
test("every managed host must return the huge explicit value and the untouched defaults after relocation",()=>{
	const boundary=["184467440737095516160","1461501637330902918203684832716283019655932542977","7",""].join("\n");
	for(const h of ["java","kotlin","dotnet"])
{const ok="optional-parameter-"+h+":21\n";assert.equal(checkManagedDefaultOutputs(h,[[ok,ok],[boundary,boundary]]),21);assert.throws(()=>checkManagedDefaultOutputs(h,[[ok,ok],[boundary,boundary.replace("2977","2976")]]));}
});
test("duplicated compiler diagnostics on one line cannot stand in for two distinct rejected calls",()=>{
	const source="Api.Word(null);\nApi.Natural(null);",a="consumer.cs(1,9): error CS1503",b="consumer.cs(2,9): error CS1503";
	assert.throws(()=>rejectedDefaultSites("dotnet",source,a+"\n"+a,/CS1503/u));
	assert.deepEqual(rejectedDefaultSites("dotnet",source,a+"\n"+b+"\n"+a,/CS1503/u),[1,2]);
});

/** @file Connect the installed callbacks' checked input and return to their actual Lean constructor. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { readClosedPackageTarGz } from "../../tests/helpers/closed-package-tar.mjs";

export const checkedCallbackCases={
	"callback-subtype": {shape: "subtype",module: "CallbackSubtypes",constructorName: "checkedPositive",argument: "1",reply: "2",recovered: "3",source: "edad7aa9b2cfd37fa5e65e0c5fc62b384b4e03741d1d33bc4e105d3e111b60c7",inputs: "03ee36c3b42ba5d47dba73b81f56375dfe5221294d80fcd7ef3e8084cda87dd5"}
	, "callback-checked-record": {shape: "checked-record",module: "CallbackCheckedRecords",constructorName: "mkInterval",argument: "1,3",reply: "4",recovered: "4",source: "e1cb5d52945432bf702db49b19abae9ecabfa6aded01550560a21afa6954d618",inputs: "1051373621e75c5867c7e99384d44edd6ec6bc1383fe158ddff5d2480621b6bf"}
};

/**
 * A declaration-level return or an unchecked raw Nat callback is not a check at the callback boundary.
 *
 * @param suite - Selected original test.
 * @param ir - IR extracted from the shipped component archive.
 */
export function checkedCallbackContract(suite,ir)
{
	assert.ok(Object.hasOwn(checkedCallbackCases,suite));const s=checkedCallbackCases[suite],nat={kind: "primitive",name: "nat"};
	const named=s.shape==="subtype" ? nat : {kind: "named",id: "lean:"+s.module+".Interval"};
	const constructor=s.module+"."+s.constructorName,ref=s.shape==="subtype" ? {constructor} : {constructor,kind: "checked-record",name: s.module+".Interval",fields: ["lo","hi"].map(name=>({name,refinement: null}))};
	const unique=(xs,id)=>{const rows=xs.filter(v=>v.id===id);assert.equal(rows.length,1,id);return rows[0];};
	const names=["callHost","makeClosure"];
	for(const name of names)
	{
		const input=name==="callHost",d=unique(ir.declarations,"lean:"+s.module+"."+name);
		const at=input ? d.parameters[0] : d.result;
		assert.deepEqual([at.type.kind,at.ownership,at.lifetime.scope],["named",input ? "borrow" : "lease",input ? "call" : "explicit"]);
		const t=unique(ir.types,at.type.id);assert.equal(t.kind,"callback");assert.deepEqual(t.callable.parameters.map(p=>p.type),[named]);
		assert.deepEqual(t.callable.result.type,input ? named : nat);
		const contract=d.source.extensions["lean-lang.org/export-contract"],call=(input ? contract.parameters[0] : contract.result).callable;
		assert.deepEqual((input ? call.result : call.parameters[0]).refinement,ref);
	}
	return {shape: s.shape,constructor,positions: ["callback-parameter","callback-result"]};
}

/**
 * Recheck both real tarballs rather than trusting copied model or declaration hashes.
 *
 * @param dir - Exact retained route handoff.
 * @param suite - Known callback fixture.
 * @param row - Independently reproduced installed package and typed observation.
 */
export async function checkedCallbackArchive(dir,suite,row)
{
	const receipt=JSON.parse(await readFile(join(dir,"component-package-receipt.json")));
	const archives={};for(const k of ["package","runtime"])
	{
		const p=receipt[k];assert.match(p.archive,/^[\w.-]+\.tgz$/u);
		const raw=await readFile(join(dir,p.archive));assert.equal(sha256(raw),k==="package" ? row.component : row.runtime);
		archives[k]=readClosedPackageTarGz(raw,{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
	}
	const app=archives.package,rt=archives.runtime,ir=app.get("metadata/binding-ir.json");
	assert.equal(row.ir,sha256(ir));assert.equal(row.typed.declarationsSha256,sha256(app.get("index.d.ts")));
	const parts=[...app.keys()].filter(k=>k.endsWith(".wasm"));assert.equal(parts.length,1);assert.match(parts[0],/^internal\/wasm\/[\w.-]+\.so\.wasm$/u);
	assert.deepEqual([...rt.keys()].filter(k=>k.endsWith(".wasm")),["internal/main.wasm"]);
	return {...checkedCallbackContract(suite,JSON.parse(ir)),sourceTree: receipt.source.treeSha256,wasm: sha256(app.get(parts[0])),core: sha256(rt.get("internal/main.wasm"))};
}

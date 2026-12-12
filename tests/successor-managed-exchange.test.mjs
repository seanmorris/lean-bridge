/** @file Projection controls only: the old exchange recordings are not successor executions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {fieldFiles} from "../scripts/lib/candidate-managed-fields.mjs";
import {exchangePrograms} from "../scripts/lib/candidate-exchange-placements.mjs";
import {successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {managedExchangeProducer,successorManagedFields} from "../scripts/lib/successor-managed-exchange.mjs";

const read=async p=>{
	try
	{return await readFile(new URL("../"+p,import.meta.url),"utf8");}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+p],{encoding: "utf8"});}
};
test("four installed languages must agree on the field contract using exactly the exchange component",async()=>{
	const archive=async name=>JSON.parse(await read("docs/evidence/candidate-226b7fe8/"+name+".json"));
	const old=await archive("managed-exchange"),fields=await archive("managed-fields");
	const input={scope: "same-job-managed-exchange",candidate: successorNpmProduct,verifier: managedExchangeProducer,comparison: old.comparisons.author,packed: old.packed};
	const reports=structuredClone(fields.groups),programs={},tickets={};
	for(const [h,file] of Object.entries(fieldFiles))
	{
		programs[h]=await read("scripts/fixtures/candidate-managed-fields/"+file);
		tickets[h]=await read("tests/fixtures/"+exchangePrograms[h]);
	}
	for(const r of Object.values(reports))Object.assign(r,{candidate: input.candidate,verifier: input.verifier,original: sha256(canonicalJson(input))});
	const check=(c,r)=>successorManagedFields(input,c,r,programs,tickets);
	const matched=check(old.callers,reports);assert.equal(matched.positions.length,96);assert.match(matched.commonOutput,/4294967294,43,44,2,0,1,2/);
	for(const change of [r=>{delete r.php;},r=>{r.jvm.rows.reviewed.facts.kotlin.runs.pop();},r=>{r.dotnet.original=fields.donor;},r=>{r.php.rows.ordinary.archive=r.php.rows.reviewed.archive;},r=>{r.dotnet.rows.ordinary.facts.dotnet.runs.fill("42\n");}])
	{
		const wrong=structuredClone(reports);change(wrong);assert.throws(()=>check(old.callers,wrong));
	}
	const spoiled=structuredClone(old.callers);spoiled.jvm.facts.ordinary.java.positions.push("fin/field");assert.throws(()=>check(spoiled,reports));
	assert.throws(()=>successorManagedFields(input,old.callers,reports,{...programs,kotlin: programs.java},tickets));
});

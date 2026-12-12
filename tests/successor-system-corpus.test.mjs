/** @file Exercise position accounting with original archived caller observations, not generated examples. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {systemCorpusClaims,systemPositions} from "../scripts/lib/successor-system-corpus.mjs";

for(const [profile,archive] of [["dotnet","nuget"],["rust","cargo"]])
	test(profile+" requires both installed routes, both original passes and the actual public callers",async()=>{
		const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+archive+"-corpus.json",import.meta.url)),r=JSON.parse(raw);
		r.inputs={};
		for(const [f,rows] of Object.entries(r.results))
		{
			const v=rows[0].facts;r.inputs[f]={caller: v.caller,test: r.originals[f].first.test,values: v.values,fault: v.faultSourceSha256,example: v.example??v.documentedSourceSha256};
		}
		const ids=systemPositions(profile,r);
		assert.equal(ids.length,profile==="dotnet"?218:220);assert.equal(new Set(ids).size,ids.length);
		assert.equal(ids.includes(profile+"/unit/ordinary-source/callback-parameter"),profile==="rust");
		assert.throws(()=>systemCorpusClaims(profile,r));
		const invalid=mutate=>{const copy=structuredClone(r);mutate(copy);assert.throws(()=>systemPositions(profile,copy));};
		invalid(c=>delete c.originals.compounds.second);
		invalid(c=>{c.results.callables[1].facts.caller=c.inputs.compounds.caller;});
		invalid(c=>{c.results.compounds[1].path="ordinary-source";});
		invalid(c=>{c.inputs["structured-callables"].example=c.inputs.callables.test;});
		invalid(c=>{c.scopes.callables[0].positions=["field"];});
	});

/** @file Distinguish callback ownership from payload positions across real released packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {compareDirectRepair,directCallParents,directCallSites,repairedDirectFile,repairedDirectParents} from "../scripts/lib/successor-direct-call-sites.mjs";

const load=async file=>{
	const p="docs/evidence/successor-c601940/"+file+".json";
	try
	{return JSON.parse(await readFile(new URL("../"+p,import.meta.url)));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+p],{maxBuffer: 4<<20}));}
};
test("six repaired package corpora exercise 44 borrowed callback and owned closure positions",async()=>{
	const read=f=>readFile(new URL("../docs/evidence/"+f,import.meta.url)),prior=await read("successor-c601940/direct-callable-sites.json");
	const repaired=f=>read("package-repair-f3376a0/"+f).then(b=>JSON.parse(b)),bundle=await repaired("direct-callable-sites.json"),ids=[];
	assert.deepEqual(Object.keys(bundle.cases).sort(),Object.keys(repairedDirectParents).sort());
	for(const [k,r] of Object.entries(bundle.cases))
	{
		const p=await repaired(repairedDirectFile(k));assert.deepEqual(compareDirectRepair(prior,k,p,r),bundle.comparisons[k]);
		ids.push(...directCallSites(k,p,r,true));const wrong=structuredClone(r);wrong.routes[0].contract.closure.position="parameter";
		assert.throws(()=>compareDirectRepair(prior,k,p,wrong));assert.throws(()=>directCallSites(k,p,r));
		if(k==="npm-corpus")
		{const bad=structuredClone(r);bad.routes[0].callers["node-typescript"].result.expired=false;assert.throws(()=>compareDirectRepair(prior,k,p,bad));}
	}
	assert.equal(new Set(ids).size,44);assert.deepEqual(ids.sort(),bundle.positions);
});
test("twelve independent consumer profiles qualify only the two exercised ownership sites per route",async()=>{
	const bundle=await load("direct-callable-sites"),ids=[];
	for(const [key,[,...hosts]] of Object.entries(directCallParents))
	{
		const parent=await load(key+"-hosted"),r=bundle.cases[key],claims=directCallSites(key,parent,r);assert.deepEqual(claims,r.positions);
		for(const h of hosts)for(const p of ["ordinary-source","reviewed-ir"])
		{
			assert.ok(claims.includes(h+"/callback/"+p+"/parameter"));assert.ok(claims.includes(h+"/closure/"+p+"/result"));
		}
		ids.push(...claims);
		const wrong=structuredClone(r);wrong.routes[0].contract.closure.position="parameter";assert.throws(()=>directCallSites(key,parent,wrong));
	}
	assert.equal(ids.length,48);assert.deepEqual([...new Set(ids)].sort(),bundle.positions);
});
test("a TypeScript metadata match cannot substitute for moved code disposal and recovery",async()=>{
	const key="npm-corpus",r=(await load("direct-callable-sites")).cases[key],parent=await load(key+"-hosted");
	for(const change of [t=>{t.relocated=false;},t=>{t.result.disposed=false;},t=>{t.resolved.direct["@lean-bridge/runtime"]="*";}])
	{
		const wrong=structuredClone(r);change(wrong.routes[1].callers["node-typescript"]);assert.throws(()=>directCallSites(key,parent,wrong));
	}
});

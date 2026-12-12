/** @file Distinguish callback ownership from payload positions across real released packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {directCallParents,directCallSites} from "../scripts/lib/successor-direct-call-sites.mjs";

const load=async file=>{
	const p="docs/evidence/successor-c601940/"+file+".json";
	try
	{return JSON.parse(await readFile(new URL("../"+p,import.meta.url)));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+p],{maxBuffer: 4<<20}));}
};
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

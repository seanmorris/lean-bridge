/** @file Verify recursive values through installed NuGet packages. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {qualifyRepairedRecursiveNuget} from "../scripts/lib/repaired-nuget-recursive-inventory.mjs";
const read=async name=>JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url)));
const sum=v=>sha256(canonicalJson(v));
test("recursive NuGet qualification requires the hosted compiler, exact feed and both independently moved public clients",async()=>{
	const r=await read("nuget-recursive-installs"),ids=await qualifyRepairedRecursiveNuget(r,new Set());
	assert.equal(ids.length,12);assert.equal(ids.filter(k=>k.includes("/alias/")).length,4);assert.ok(!ids.some(k=>k.endsWith("/field")));
	await assert.rejects(qualifyRepairedRecursiveNuget(r,new Set(ids)));
	await assert.rejects(qualifyRepairedRecursiveNuget(await read("nuget-recursive-install-control"),new Set()));
	for(const change of [
		x=>{x.attempt++;},x=>{x.routes[1].upload=x.routes[0].upload;}
		, x=>{x.routes[0].builds[1].capture.author=x.routes[0].builds[0].capture.author;}
		, x=>{x.routes[1].builds[0].capture.cache.policy="on";}
		, x=>{x.routes[0].facts.negative.pop();}
		, x=>{x.installs[0].run.observations.relocated.pop();}
		, x=>{x.installs[0].run.resolved.requested={};}
		, x=>{x.installs.reverse();}
	]){
		const x=structuredClone(r);change(x);
		for(const row of x.routes)
{
			row.trials=row.builds.map(({pass,report,capture})=>sum({route: row.route,pass,report,facts: row.facts,capture}));
			row.comparison=sum({candidate: x.candidate,verifier: x.verifier,route: row.route,inputs: row.inputs,tools: x.tools,trials: row.trials,facts: row.facts});
}
		await assert.rejects(qualifyRepairedRecursiveNuget(x,new Set()));
	}
});

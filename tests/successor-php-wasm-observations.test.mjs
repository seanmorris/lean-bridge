/** @file A hosted result and a different downstream graph, lexical mode, or authoring route cannot qualify a PHP case. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {phpWasmInventory,phpWasmCorpusPositions} from "../scripts/lib/successor-php-wasm-observations.mjs";

/** Load the compact bundle even in a sparse checkout without evidence files. */
async function receipt()
{
	const p="docs/evidence/successor-c601940/php-wasm-corpus-hosted.json";
	try
	{return JSON.parse(await readFile(new URL("../"+p,import.meta.url)));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+p]));}
}
test("six paired PHP packages qualify exactly the union of observed installed positions",async()=>{
	const r=await receipt(),ids=phpWasmInventory(r);
	assert.equal(ids.length,270);assert.equal(new Set(ids).size,270);
	delete r.suites.variants;assert.throws(()=>phpWasmInventory(r));
});
test("manual interpreter wiring, a swapped route, and a wrong but well-formed observation are rejected",async()=>{
	const r=await receipt(),{hosted,install}=r.suites.callables,route="ordinary-source";
	for(const change of [
		x=>{x.routes[route].graph.direct["php-wasm"]="0.1.0";}
		, x=>{x.routes[route]=x.routes["reviewed-ir"];}
		, x=>{x.routes[route].runs[2].observed="a".repeat(64);}
		, x=>{x.routes[route].runs.pop();}
		, x=>{x.reports.second=x.reports.first;}
	]) {
		const wrong=structuredClone(install);change(wrong);assert.throws(()=>phpWasmCorpusPositions("callables",hosted,wrong));
	}
	assert.throws(()=>phpWasmCorpusPositions("callables",hosted,r.suites.compounds.install));
});

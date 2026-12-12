/** @file Do not reuse a neighbor library, wrong interpreter, or negative case for an installed claim. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {scriptedOracleClaims} from "../scripts/lib/successor-scripted-oracle-claims.mjs";

const route="ordinary-source",read=async(n,p="")=>JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/"+p+n+"-"+route+"-hosted.json",import.meta.url)));
const pair=p=>Promise.all(["shop","telemetry"].map(n=>read(n,p)));
test("the two real libraries agree on 41 Ruby positions per route; 3.11 observations are not 3.12 evidence",async()=>{
	const r=await pair("scripted-oracle/"),n=await pair(""),claims=scriptedOracleClaims(r,n,route);
	assert.equal(claims.ruby.length,41);assert.equal(claims.python311.length,41);assert.equal(claims.python312,undefined);
	for(const alter of [a=>{a[0].hosted.job++;},a=>{a[1].installs.python.version="3.12.16";},a=>{a[1].installs.ruby.positives[claims.ruby[0]]=[a[1].installs.ruby.errors[0]];}])
	{
		const trial=structuredClone(r);alter(trial);assert.throws(()=>scriptedOracleClaims(trial,n,route));
	}
	delete r[1].installs.ruby.positives[claims.ruby[0]];assert.equal(scriptedOracleClaims(r,n,route).ruby.length,40);
});

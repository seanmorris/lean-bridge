/** @file Accept actual observed fields and Unit arguments only in their original package, language and position. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {managedPayloadPositions,managedUnitPositions} from "../scripts/lib/successor-managed-field-witnesses.mjs";

const read=async name=>{
	const path="docs/evidence/successor-c601940/"+name+".json";
	try
	{return JSON.parse(await readFile(new URL("../"+path,import.meta.url)));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+path],{maxBuffer: 4<<20}));}
};
test("moving Unit clients adds no duplicate positions; extra direct dependencies and lost recovery fail",async()=>{
	for(const [host,file,parent] of [["jvm","jvm-unit-restore","jvm-corpus-hosted"],["dotnet","nuget-unit-restore","nuget-corpus-hosted"]])
	{
		const [r,p]=await Promise.all([read(file),read(parent)]),ids=managedUnitPositions(r,p,host);
		assert.equal(ids.length,host==="jvm"?4:2);
		assert.ok(ids.every(id=>id.endsWith("/callback-parameter")&&id.includes("/unit/")));
		const wrong=structuredClone(r);
		if(host==="jvm")wrong.routes[0].resolved.direct.push("org.jetbrains.kotlin:kotlin-stdlib:2.2.0");
		else wrong.routes[0].observation.runs[1].recovered=false;
		assert.throws(()=>managedUnitPositions(wrong,p,host));
	}
});
test("named record members count once; a missing JVM rows accessor or the wrong binary cannot count",async()=>{
	const parents={};
	for(const [name,source] of [["jvm-structured-corpus","jvm"],["nuget-corpus","nuget"],["cargo-corpus","cargo"]])
		parents[name]=await read(source+"-corpus-hosted");
	const r=await read("managed-payload-fields"),ids=managedPayloadPositions(r,parents);
	assert.equal(ids.length,20);assert.ok(ids.every(id=>id.endsWith("/field")));
	assert.deepEqual(ids.filter(id=>id.includes("/array/")).map(id=>id.split("/")[0]),["java","java","kotlin","kotlin"]);
	const wrong=structuredClone(r);delete wrong.bases["jvm-structured-corpus"].routes[0].callers.kotlin.arrayApi;
	assert.throws(()=>managedPayloadPositions(wrong,parents));
	r.bases["cargo-corpus"].routes[1].archive=r.bases["cargo-corpus"].routes[0].archive;
	assert.throws(()=>managedPayloadPositions(r,parents));
});

/** @file Only exact, independently rebuilt and relocated Java/Kotlin public fields contribute positions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {successorJvmFieldKeys} from "../scripts/lib/successor-jvm-fields.mjs";

test("both installed Maven clients must read the member and resolve the component's dependencies",async()=>{
	const path="docs/evidence/successor-c601940/jvm-fields-hosted.json";
	const raw=await readFile(new URL("../"+path,import.meta.url)).catch(e=>{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path]);});
	const r=JSON.parse(raw),ids=successorJvmFieldKeys(r);assert.equal(new Set(ids).size,96);
	for(const h of ["java","kotlin"])for(const route of ["ordinary-source","reviewed-ir"])for(const shape of ["unit","list","alias","variant","record"])assert.ok(ids.includes(h+"/"+shape+"/"+route+"/field"));
	const ordinary=x=>x.suites.collections.routes[0];
	for(const change of [x=>{x.hosted.uploads["aliases-first"]=x.hosted.uploads["aliases-second"];},x=>{x.suites.variants.originals.second.tap="";},x=>{ordinary(x).callers.kotlin.fields.pop();},x=>{ordinary(x).callers.java.closure={};},x=>{ordinary(x).callers.kotlin.compilerRejections=0;},x=>{delete x.suites.aliases.routes["reviewed-ir"].callers.java;},x=>{x.suites.variants.routes["reviewed-ir"].callers.kotlin.fields[1].member="current";}])
	{const wrong=structuredClone(r);change(wrong);assert.throws(()=>successorJvmFieldKeys(wrong));}
});

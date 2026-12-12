/** @file Use the frozen observations as test inputs, never as successor installed evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {portableExchangeHosts} from "../scripts/lib/candidate-portable-exchange.mjs";
import {portableFieldFiles,checkPortableFieldReport} from "../scripts/lib/candidate-portable-fields.mjs";
import {successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {portableExchangeProducer,successorPortableFields} from "../scripts/lib/successor-portable-exchange.mjs";

const read=async path=>{
	try
	{return await readFile(new URL("../"+path,import.meta.url),"utf8");}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path],{encoding: "utf8",maxBuffer: 8<<20});}
};
test("each relocated field caller uses the same release and interpreter as its exchange test",async()=>{
	const old=async file=>JSON.parse(await read("docs/evidence/candidate-226b7fe8/"+file+".json"));
	const donor=await old("portable-exchange"),fields=await old("portable-fields"),reference=await old("managed-fields");
	const input={scope: "same-job-portable-exchange",candidate: successorNpmProduct,verifier: portableExchangeProducer,comparison: donor.comparisons.author,packed: donor.packed,vendor: donor.vendor};
	const reports=structuredClone(fields.groups),programs={},exchange={};
	for(const [host,[,ext]] of Object.entries(portableExchangeHosts))
	{
		checkPortableFieldReport(fields.groups[host],host,donor,fields.programs,reference);
		programs[host]=await read("scripts/fixtures/candidate-portable-fields/"+portableFieldFiles[host]);
		const src=name=>read("tests/fixtures/structured-types/tariff-"+name+"."+ext);
		exchange[host]={application: await src("application-function"),observer: await src("incoming-observer"),tickets: host==="rust"?await read("scripts/fixtures/candidate-ticket-exchange.rs"):await src("ticket-application")};
		Object.assign(reports[host],{candidate: input.candidate,verifier: input.verifier,original: sha256(canonicalJson(input))});
	}
	const check=(c,r)=>successorPortableFields(input,c,r,programs,exchange),result=check(donor.callers,reports);
	assert.equal(result.positions.length,72);assert.equal(result.commonOutput,reference.groups.jvm.rows.reviewed.facts.java.runs[1]);
	for(const mutate of [r=>{delete r.ruby;},r=>{r.rust.original="0".repeat(64);},r=>{r.python.rows.reviewed.floors.pop();},r=>{r.ruby.rows.reviewed.archive=r.ruby.rows.ordinary.archive;},r=>{r.rust.rows.ordinary.floors[0].details.vendor="0".repeat(64);},r=>{r.ruby.rows.reviewed.floors[0].runs.pop();},r=>{r.python.rows.ordinary.floors[0].runs[1]="0\n";}])
	{
		const wrong=structuredClone(reports);mutate(wrong);assert.throws(()=>check(donor.callers,wrong));
	}
	const callers=structuredClone(donor.callers);callers.rust.facts.ordinary.rust.positions.push("uint32/result");assert.throws(()=>check(callers,reports));
	assert.throws(()=>successorPortableFields(input,donor.callers,reports,{...programs,rust: programs.python},exchange));
});

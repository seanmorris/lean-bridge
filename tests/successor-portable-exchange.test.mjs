/** @file Use the frozen observations as test inputs, never as successor installed evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {portableExchangeHosts} from "../scripts/lib/candidate-portable-exchange.mjs";
import {portableFieldFiles,checkPortableFieldReport} from "../scripts/lib/candidate-portable-fields.mjs";
import {successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {portableExchangeProducer,repairedPortableExchangeProducer,portableFieldRepair,restoredPortableFields,successorPortableFields} from "../scripts/lib/successor-portable-exchange.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {portableResumeInput} from "../scripts/lib/successor-portable-resume.mjs";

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
	// Routing controls only: neither the earlier producer nor earlier field reports authenticate a repair.
	const changed={...input,candidate: workshopPackageProduct,verifier: repairedPortableExchangeProducer};
	assert.throws(()=>successorPortableFields(input,donor.callers,reports,programs,exchange,true));
	assert.throws(()=>successorPortableFields(changed,donor.callers,reports,programs,exchange,true));
	const rebound=structuredClone(reports);
	for(const row of Object.values(rebound))Object.assign(row,{candidate: changed.candidate,verifier: changed.verifier,original: sha256(canonicalJson(changed))});
	assert.deepEqual(successorPortableFields(changed,donor.callers,rebound,programs,exchange,true),result);
	assert.throws(()=>successorPortableFields(changed,donor.callers,rebound,programs,exchange));
	assert.equal(result.positions.length,72);assert.equal(result.commonOutput,reference.groups.jvm.rows.reviewed.facts.java.runs[1]);
	for(const mutate of [r=>{delete r.ruby;},r=>{r.rust.original="0".repeat(64);},r=>{r.python.rows.reviewed.floors.pop();},r=>{r.ruby.rows.reviewed.archive=r.ruby.rows.ordinary.archive;},r=>{r.rust.rows.ordinary.floors[0].details.vendor="0".repeat(64);},r=>{r.ruby.rows.reviewed.floors[0].runs.pop();},r=>{r.python.rows.ordinary.floors[0].runs[1]="0\n";}])
	{
		const wrong=structuredClone(reports);mutate(wrong);assert.throws(()=>check(donor.callers,wrong));
	}
	const callers=structuredClone(donor.callers);callers.rust.facts.ordinary.rust.positions.push("uint32/result");assert.throws(()=>check(callers,reports));
	assert.throws(()=>successorPortableFields(input,donor.callers,reports,{...programs,rust: programs.python},exchange));
	// Projection control only. Rebind the old test values to the actual new package and interpreter
	// identities to exercise the recovery join; these rows do not count as installed evidence.
	const parent=JSON.parse(await read("docs/evidence/successor-c601940/portable-exchange-base-hosted.json"));
	const fresh=structuredClone(reports),resumed=portableResumeInput(parent,portableFieldRepair);
	for(const [host,[target]] of Object.entries(portableExchangeHosts))
	{
		const r=fresh[host];r.original=sha256(canonicalJson(resumed));r.verifier=portableFieldRepair;
		for(const [route,row] of Object.entries(r.rows))
		{
			const p=parent.packed[route],original=parent.callers[host].facts[route][host].floors;
			Object.assign(row,{tree: p.tree,receipt: p.receipt,component: p.component,archive: p.packages[target].archive});
			for(const [i,f] of row.floors.entries())
			{
				f.version=original[i].version;f.tool=original[i].tool;
				if(host==="ruby")f.details.cache=row.archive;
				else if(host==="python")f.details.dependency=original[i].dependency;
				else Object.assign(f.details,{vendor: parent.vendor[route].archive,releaseLock: parent.vendor[route].lock});
			}
		}
	}
	const checkRestored=(p,r)=>restoredPortableFields(p,r,programs,exchange);
	assert.deepEqual(checkRestored(parent,fresh).positions,result.positions);
	assert.throws(()=>portableResumeInput(parent,parent.verifier));
	assert.throws(()=>checkRestored({...parent,job: 1},fresh));assert.throws(()=>checkRestored(parent,reports));
	const swapped=structuredClone(fresh);swapped.rust.rows.ordinary.archive=swapped.rust.rows.reviewed.archive;
	assert.throws(()=>checkRestored(parent,swapped));
});

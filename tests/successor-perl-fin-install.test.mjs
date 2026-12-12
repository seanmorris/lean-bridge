/** @file Require component-only installs to reproduce the exact Fin boundary and recovery observations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {authenticatedFinParent,finInstallMatches,resolvedFinPositions} from "../scripts/lib/successor-perl-fin-install.mjs";

const receipt=name=>{
	const path="docs/evidence/successor-c601940/"+name+".json";
	try
	{return readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
	{if(error.code!=="ENOENT")throw error;return execFileSync("git",["show","HEAD:"+path]);}
};
const bytes=receipt("perl-fin-replies-hosted");
const p=authenticatedFinParent(bytes);
test("all 16 component-only installs corroborate the original two positions",()=>{
	const r=JSON.parse(receipt("perl-fin-by-name-hosted"));assert.deepEqual(resolvedFinPositions(r,p),p.positions);
	for(const change of [v=>{v.installs.pop();},v=>{v.installs[1]=v.installs[0];},v=>{v.installs[0].traces.runtime.archive=v.installs[0].traces.component.archive;},v=>{delete v.installs[0].resolution;}])
	{
		const wrong=structuredClone(r);change(wrong.verified);assert.throws(()=>resolvedFinPositions(wrong,p));
	}
});
test("the reviewed Fin receipt is immutable, including its known archive identity",()=>{
	assert.throws(()=>authenticatedFinParent(Buffer.concat([bytes,Buffer.from("\n")])));
	assert.throws(()=>authenticatedFinParent(Buffer.from(bytes.toString().replace(String(p.hosted.upload),"1"))));
});
test("a resolution hash alone does not replace either original build, the ABI, or the recovery call",()=>{
	const ref=p.report.runs[0],row={...ref,observations: p.report.samples[ref.observations],resolution: "f".repeat(64)};
	const check=(parent,r)=>finInstallMatches(parent,ref.route,ref.abi,ref.mode,r);
	check(p,row);
	for(const change of [
		r=>{delete r.resolution;}
		, r=>{r.interpreter.identity.useithreads="";}
		, r=>{r.validChecks=0;}
		, r=>{r.locations.pop();}
		, r=>{r.observations[0].nextValid="0";}
		, r=>{r.observations[0].observed={value: "5"};}
		, r=>{r.traces.runtime.archive="0".repeat(64);}
		, r=>{r.traces.component.operation="generated-xs-only";}
	]){
		const broken=structuredClone(row);change(broken);assert.throws(()=>check(p,broken));
	}
	const missing=structuredClone(p);missing.report.runs=missing.report.runs.filter(r=>r.pass==="first");
	assert.throws(()=>check(missing,row));
});

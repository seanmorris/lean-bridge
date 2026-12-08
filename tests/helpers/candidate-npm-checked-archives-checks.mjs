/** @file Historical package controls exercise the new emitted TypeScript callers, never candidate coverage. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { runStrictNpmCaller } from "../../scripts/lib/candidate-ts-records.mjs";
import { checkNpmCheckedPackage,checkNpmCheckedRepeats } from "../../scripts/lib/candidate-npm-checked.mjs";

const control={
	callbacksubtypes: "callback-subtype-browser-20261022/hosted/output/callback-subtype-browser-ci/records/ordinary"
	, callbackcheckedrecords: "callback-checked-record-browser-20261023/hosted/output/callback-checked-record-browser-ci/records/reviewed"
};
for(const [selection,dir] of Object.entries(control)) test("strict "+selection+" caller executes the original historical package",async t=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-npm-checked-control-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
	const handoff="docs/evidence/"+dir+"/handoff";
	const archive=execFileSync("git",["archive",corpusCandidate+":"+handoff],{maxBuffer: 16<<20});
	execFileSync("tar",["-x","-C",scratch],{input: archive});
	const accepted=await runStrictNpmCaller(scratch,selection);
	assert.match(accepted.emittedSha256,/^[a-f0-9]{64}$/u);assert.notEqual(accepted.sourceSha256,accepted.emittedSha256);
	const r=JSON.parse(await readFile(join(scratch,"component-package-receipt.json"))),reportPath=dir.slice(0,dir.lastIndexOf("/"));
	const report=JSON.parse(execFileSync("git",["show",corpusCandidate+":docs/evidence/"+reportPath+"/report.json"]));
	const build=report.builds[selection==="callbackcheckedrecords" ? 2 : 0],ir=execFileSync("tar",["-xOzf",join(scratch,r.package.archive),"package/metadata/binding-ir.json"]);
	checkNpmCheckedPackage(build,ir,r,accepted);
	assert.throws(()=>checkNpmCheckedPackage(build,ir,r,{...accepted,component: accepted.runtime}));
});

test("an ordinary rebuild cannot substitute for a second reviewed build",()=>{
	const row=(route,i)=>({route,component: "component-"+i,runtime: "shared"}),both=["ordinary","reviewed"].map(row);
	checkNpmCheckedRepeats([both,structuredClone(both)],"callback-subtype");
	assert.throws(()=>checkNpmCheckedRepeats([both],"callback-subtype"));
	const bad=structuredClone(both);bad[1].component=both[0].component;
	assert.throws(()=>checkNpmCheckedRepeats([both,bad],"callback-checked-record"));
	assert.throws(()=>checkNpmCheckedRepeats([both,both],"dependent-checked-record"));

});

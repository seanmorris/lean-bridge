/** @file Test the bounded npm caller against candidate-generated adapters; never count this model as release evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {pathToFileURL} from "node:url";
import {generateJavaScriptPackage} from "../../src/backends/javascript/generate.mjs";
import {checkFinBrowserResult,finContract,finOutcome,finPositions,finSelection} from "../../scripts/lib/candidate-npm-fin-callbacks.mjs";
import {executeCorpus} from "../fixtures/candidate-npm-consumers/fin-callbacks.mjs";

const request={module: "reviewedcallbacks"},review=()=>finSelection("reviewed-ir").expected;
test("the npm review covers four bounded positions but not a second record field",()=>{
	const ir=review(),ts=generateJavaScriptPackage(ir)["index.d.ts"];
	assert.deepEqual(finContract(ir,ts).positions,["parameter","result","callback-parameter","callback-result"]);
	assert.equal(finPositions.includes("field"),false);
	assert.throws(()=>finContract(ir,ts.replace("function three(","function unrelated(")));
	ir.declarations.find(x=>x.name==="three").source.extensions["lean-lang.org/refinements"].result.bound="4";
	assert.throws(()=>finContract(ir,ts));
});
test("a page observation cannot stand in for a worker or omit a failed reply recovery",()=>{
	const actual={schemaVersion: 1,profile: "browser-worker",module: request.module,realm: "dedicated-worker",results: finOutcome,hostVersion: "123.4"};
	checkFinBrowserResult(actual,"browser-worker");
	assert.throws(()=>checkFinBrowserResult({...actual,realm: "window"},"browser-worker"));
	assert.throws(()=>checkFinBrowserResult({...actual,results: {...finOutcome,recovered: ["0"]}},"browser-worker"));
});
test("the callers exercise the generated public guards and reject a failure attributed to the wrong boundary",async t=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-fin-consumer-control-"));t.after(()=>rm(scratch,{recursive: true}));
	const pkg=join(scratch,"node_modules","reviewedcallbacks"),files=generateJavaScriptPackage(review());
	await mkdir(join(pkg,"internal"),{recursive: true});
	for(const name of ["package.json","index.d.ts","index.mjs","internal/validators.mjs"]) await writeFile(join(pkg,name),files[name]);
	// A pure stand-in for the four Lean functions. Only the generated package supplies range checks.
	await writeFile(join(pkg,"internal/runtime.mjs"),[
		"const lease=f=>Object.assign(f,{dispose(){}});"
		, "const bodies={three:(f,x)=>f(x),scaler:k=>lease(x=>x*k),counter:k=>lease(x=>(k+x)%10n),visit:f=>[0n,1n,2n,3n,4n].reduce((s,x)=>s+f(x),0n)};"
		, "export const runtime={call:(name,args)=>bodies[name.split('.').at(-1)](...args)};"
	].join("\n"));
	const api=await import(pathToFileURL(join(pkg,"index.mjs")).href);
	assert.deepEqual(executeCorpus(request,api),finOutcome);
	const wrongSite=(f,v)=>{
		try
		{return api.three(f,v);}
		catch(e)
		{throw new Error(e.message.replace("three.arg0.result","three.result"),{cause: e});}
	};
	const late={...api,three: wrongSite};
	assert.throws(()=>executeCorpus(request,late),/three\.result must be/u);
	const early={...api,three: (f,v)=>{if(v===-1n) f(0n);return api.three(f,v);}};
	assert.throws(()=>executeCorpus(request,early),/Invalid argument reached application/u);
	await writeFile(join(scratch,"package.json"),'{"type":"module"}');
	await cp(new URL("../fixtures/candidate-npm-consumers/reviewedcallbacks.ts",import.meta.url),join(scratch,"caller.ts"));
	const tsc=createRequire(import.meta.url).resolve("typescript/lib/tsc");
	await writeFile(join(scratch,"tsconfig.json"),JSON.stringify({compilerOptions: {strict: true,target: "ES2022",module: "NodeNext",lib: ["ES2022","ESNext.Disposable","DOM"],types: []},files: ["caller.ts"]}));
	execFileSync(process.execPath,[tsc,"--project","tsconfig.json"],{cwd: scratch});
	assert.deepEqual(JSON.parse(execFileSync(process.execPath,["caller.js"],{cwd: scratch})),finOutcome);
});

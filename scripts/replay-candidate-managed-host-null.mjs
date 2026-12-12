/** @file Replay both original managed releases serially, with separate inspection and host-execution receipts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedNullOrigin,managedProfiles,managedRoutes,managedVerifier,stockNullNuget} from "./lib/candidate-managed-null-origin.mjs";
import {replayManagedNullRoute} from "./lib/candidate-managed-null-route.mjs";
import {reinstallManagedNull} from "./lib/candidate-managed-null-clients.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {pathToFileURL} from "node:url";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {successorNugetNullPositions} from "./lib/successor-managed-null-positions.mjs";

const args=process.argv.slice(2),successor=args[0]==="--successor",candidate=successor?successorNpmProduct:corpusCandidate;
const [group,checkout,mode,dest,...rest]=successor?args.slice(1):args;assert.ok(Object.hasOwn(managedProfiles,group) && checkout && ["--inspect","--execute"].includes(mode) && dest && !rest.length);
if(successor)assert.deepEqual([group,mode],["dotnet","--execute"]);
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};clean();
const {hosted,log,originals}=managedNullOrigin(group,successor),rows=[],uploads={};
for(const route of managedRoutes)
{
	const {artifact: a,comparison}=originals[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	console.log(group+" "+route+": verify original upload "+a.id);
	const reinstall=mode==="--inspect"?null:async args=>{
		const token=process.env.GH_TOKEN,alternate=process.env.GITHUB_TOKEN;delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
		try
		{
			if(successor)return await runNamedNullNuget({load: p=>import(pathToFileURL(resolve(cwd,p)).href),file: args.file,archive: args.archive,caller: args.source("dotnet"),command: process.env.LEAN_BRIDGE_DOTNET});
			return await reinstallManagedNull(args);
		}
		finally
		{if(token) process.env.GH_TOKEN=token;if(alternate) process.env.GITHUB_TOKEN=alternate;}
	};
	const row=await withBoundedCandidateArchive(a,null,96,root=>replayManagedNullRoute({root,cwd,group,route,comparison,reinstall,named: originals[route].named}));
	rows.push(row);console.log(group+" "+route+" "+mode.slice(2)+": "+sha256(canonicalJson(row)));
}
const [a,b]=rows;assert.deepEqual(a.inputs,b.inputs);assert.equal(a.runtimeIdentity,b.runtimeIdentity);
for(const k of ["receipt","tree","model","binding"]) assert.notEqual(a.facts[k],b.facts[k],k);assert.notEqual(a.archive,b.archive);
clean();const record={schemaVersion: 1,scope: (successor?"stock-":"")+"managed-host-null-"+mode.slice(2),candidate,verifier: successor?stockNullNuget.verifier:managedVerifier,group,hosted: {...hosted,uploads},log,rows};
if(successor)assert.equal(successorNugetNullPositions(record).length,10);const report=canonicalJson(record);
await writeFile(output,report,{flag: "wx"});console.log(group+" original "+mode.slice(2)+" receipt: "+sha256(report));

/** @file Replay both original managed releases serially, with separate inspection and host-execution receipts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedNullOrigin,managedProfiles,managedRoutes} from "./lib/candidate-managed-null-origin.mjs";
import {replayManagedNullRoute} from "./lib/candidate-managed-null-route.mjs";
import {reinstallManagedNull} from "./lib/candidate-managed-null-clients.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {pathToFileURL} from "node:url";
import {auditNugetBuildPaths,runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {successorNugetNullPositions} from "./lib/successor-managed-null-positions.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {qualifyManagedNullReplay} from "./lib/repaired-managed-null-inventory.mjs";

const args=process.argv.slice(2),audit=args[0]==="--audit-paths",deployments={};
if(audit)args.shift();
const repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [group,checkout,mode,dest,...rest]=successor?args.slice(1):args;assert.ok(Object.hasOwn(managedProfiles,group) && checkout && ["--inspect","--execute"].includes(mode) && dest);
const maven=successor&&group==="jvm";
assert.equal(rest.length,maven||repair?2:0);if(rest.length)assert.ok(rest.every(s=>/^[1-9]\d*$/u.test(s)&&Number.isSafeInteger(Number(s))));
if(successor)assert.equal(mode,"--execute");
if(audit)assert.ok(repair&&group==="dotnet");
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};clean();
const {hosted,log,originals,verifier}=managedNullOrigin(group,successor,maven||repair?{run: Number(rest[0]),job: Number(rest[1])}:undefined,repair),rows=[],uploads={};
for(const route of managedRoutes)
{
	const {artifact: a,comparison}=originals[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	console.log(group+" "+route+": verify original upload "+a.id);
	const reinstall=mode==="--inspect"?null:async args=>{
		const token=process.env.GH_TOKEN,alternate=process.env.GITHUB_TOKEN;delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
		try
		{
			if(maven)
			{
				const {runNamedNullMaven}=await import("./lib/successor-managed-null-maven.mjs");return await runNamedNullMaven({...args,isolated: repair});
			}
			if(successor)
			{
				const client={load: p=>import(pathToFileURL(resolve(cwd,p)).href),file: args.file,archive: args.archive,caller: args.source("dotnet"),command: process.env.LEAN_BRIDGE_DOTNET,isolated: repair};
				if(!audit)return await runNamedNullNuget(client);
				const runs=await auditNugetBuildPaths(client);
				deployments[route]=runs;
				const {deployment,...local}=runs[0];
				assert.equal(sha256(canonicalJson(deployment)),local.deployed);
				return local;
			}
			return await reinstallManagedNull(args);
		}
		finally
		{if(token) process.env.GH_TOKEN=token;if(alternate) process.env.GITHUB_TOKEN=alternate;}
	};
	const row=await withBoundedCandidateArchive(a,null,96,root=>replayManagedNullRoute({root,cwd,group,route,comparison,reinstall,named: originals[route].named,namedVerifier: verifier,captures: originals[route].captures}));
	rows.push(row);console.log(group+" "+route+" "+mode.slice(2)+": "+sha256(canonicalJson(row)));
}
const [a,b]=rows;assert.deepEqual(a.inputs,b.inputs);assert.equal(a.runtimeIdentity,b.runtimeIdentity);
for(const k of ["receipt","tree","model","binding"]) assert.notEqual(a.facts[k],b.facts[k],k);assert.notEqual(a.archive,b.archive);
clean();const record={schemaVersion: 1,scope: (repair?"repaired-stock-":successor?"stock-":"")+"managed-host-null-"+mode.slice(2),candidate,verifier,group,hosted: {...hosted,uploads},log,rows};
if(repair)
{
	assert.equal((await qualifyManagedNullReplay(record,group,{...hosted,log},new Set())).length,maven?20:10);
}else if(maven)
{
	const {successorMavenNullPositions,checkManagedNullParity}=await import("./lib/successor-managed-null-maven-positions.mjs");assert.equal(successorMavenNullPositions(record,{verifier,...hosted}).length,20);
	const bytes=await readFile(new URL("../docs/evidence/successor-c601940/dotnet-host-null-hosted.json",import.meta.url));
	assert.equal(sha256(bytes),"f660348311d020a8ef0740e28a4e556f49ae4126500f327f0f084c4e6defad92");
	const peer=JSON.parse(bytes);assert.equal(successorNugetNullPositions(peer).length,10);checkManagedNullParity(rows,peer.rows);
}
else if(successor)assert.equal(successorNugetNullPositions(record).length,10);
const report=canonicalJson(audit?{record,deployments}:record);
await writeFile(output,report,{flag: "wx"});console.log(group+" original "+mode.slice(2)+" receipt: "+sha256(report));

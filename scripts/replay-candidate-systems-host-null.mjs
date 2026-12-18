/** @file Authenticate both original systems HostNull uploads and verify eight independently rebuilt releases. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {systemsNullJob,checkSystemsNullRoute} from "./lib/candidate-systems-null-route.mjs";
import {runSystemsNullConsumers} from "./lib/candidate-systems-null-consumers.mjs";
import {auditSystemsLinkage} from "./lib/candidate-systems-null-linkage.mjs";

const [checkout,output,mode="--inspect",...rest]=process.argv.slice(2);assert.ok(checkout && output && ["--inspect","--execute","--link-audit"].includes(mode) && !rest.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+systemsNullJob.run),job=singleAttemptJob(api,run),list=api("runs/"+run.id+"/artifacts?per_page=100");
assert.deepEqual([job.id,list.total_count,list.artifacts.length],[systemsNullJob.job,2,2]);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
assert.deepEqual(events.filter(s=>s.endsWith(": execute unchanged systems HostNull release and relocation checks")),["first","second"].map(p=>p+": execute unchanged systems HostNull release and relocation checks"));
const uploads={},rows=[];
for(const route of ["ordinary","reviewed"])
{
	const tag="systems-host-null",suite=tag+"-"+route;
	const lane={...systemsNullJob,host: "systems",tag,only: suite,workflow: "candidate-systems-host-null.yml",title: "Installed HostNull in C, C++, Rust and WIT/WASI",setup: ["Check out the archive verifier","Check out the exact candidate and its original callers","Install the pinned producer and systems tools"],execution: "Rebuild both releases and execute all four relocated hosts twice",uploadStep: "Retain the "+route+" systems release and both original results",requireSuccess: true,maxMiB: 300};
	const found=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+lane.verifier);assert.equal(found.length,1);
	const a=api("artifacts/"+found[0].id);assert.equal(a.id,found[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	const prefix=route+" verified systems HostNull ",lines=events.filter(s=>s.startsWith(prefix));assert.equal(lines.length,1);
	const comparison=lines[0].slice(prefix.length);assert.match(comparison,/^[0-9a-f]{64}$/u);
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};console.log(route+": authenticate original systems upload "+a.id);
	const execute=mode==="--inspect"?null:async opts=>{
		const token=process.env.GH_TOKEN,alt=process.env.GITHUB_TOKEN;delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
		try
		{return await (mode==="--link-audit"?auditSystemsLinkage:runSystemsNullConsumers)(opts);}
		finally
		{if(token) process.env.GH_TOKEN=token;if(alt) process.env.GITHUB_TOKEN=alt;}
	};
	rows.push(await withBoundedCandidateArchive(a,null,lane.maxMiB,root=>checkSystemsNullRoute({root,route,cwd,blob,comparison,execute})));
}
const [a,b]=rows;assert.deepEqual(a.sources,b.sources);assert.deepEqual(a.registry,b.registry);assert.equal(a.facts.semantic,b.facts.semantic);
for(const k of ["tree","binding","model","receipt"]) assert.notEqual(a.facts[k],b.facts[k]);
for(const [i,build] of a.builds.entries()) for(const k of ["summary","tap","originalCheck"]) assert.equal(build[k],b.builds[i][k]);
assert.equal(new Set(rows.flatMap(row=>Object.values(row.packages).map(p=>p.archive))).size,8);clean();
const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,uploads};
const bytes=canonicalJson({schemaVersion: 1,scope: "systems-host-null-"+mode.slice(2),candidate,verifier: systemsNullJob.verifier,hosted,log: sha256(log),rows});
await writeFile(resolve(output),bytes,{flag: "wx"});console.log("Systems nullable release receipt: "+sha256(bytes));

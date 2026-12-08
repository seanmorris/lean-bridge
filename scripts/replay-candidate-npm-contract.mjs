/** @file Reinstall archived npm contracts, execute their typed clients, and verify all original browser and compiler records. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate as candidate } from "./lib/candidate-npm-corpus.mjs";
import { inspectNpmContract } from "./lib/candidate-npm-contract-build.mjs";
import { checkNpmContractOrigin,contractSteps,checkedSteps,npmContractVerifier,npmCheckedVerifier } from "./lib/candidate-npm-contract-origin.mjs";
import { inspectNpmChecked } from "./lib/candidate-npm-checked.mjs";
import { checkedCallbackArchive } from "./lib/candidate-npm-checked-positions.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";

const [checkout,id,suite,dest,zip,...extra]=process.argv.slice(2),checked=Object.hasOwn(checkedSteps,suite),verifier=checked ? npmCheckedVerifier : npmContractVerifier;
assert.ok(dest && !extra.length && /^[1-9]\d*$/u.test(id) && (checked || Object.hasOwn(contractSteps,suite)));
const cwd=await realpath(checkout),output=resolve(dest),git=(...xs)=>execFileSync("git",xs,{cwd}).toString().trim();
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no"),"");assert.equal(git("rev-parse","HEAD"),candidate);clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+id);assert.equal(run.id,Number(id));assert.equal(run.status,"completed","Wait for the terminal npm job");
const jobs=api("runs/"+id+"/attempts/1/jobs?per_page=100");assert.equal(jobs.total_count,1);assert.equal(jobs.jobs.length,1);
const job=api("jobs/"+jobs.jobs[0].id);assert.equal(job.id,jobs.jobs[0].id);
const list=api("runs/"+id+"/artifacts?per_page=100");assert.equal(list.total_count,list.artifacts.length);assert.ok(list.total_count<=2);
const matches=list.artifacts.filter(a=>a.name==="candidate-"+(checked ? "npm-" : "")+suite+"-"+candidate+"-"+verifier);assert.equal(matches.length,1);
const a=api("artifacts/"+matches[0].id);assert.equal(a.id,matches[0].id);checkNpmContractOrigin(suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
await withBoundedCandidateArchive(a,zip,100,async root=>{
	const raw=await readFile(join(root,"comparison.json")),original=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(original));
	assert.deepEqual(events.filter(e=>e.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	const replay=checked ? await inspectNpmChecked(cwd,root,suite) : await inspectNpmContract(root,suite,cwd),localNode=process.version;
	for(const [i,r] of (replay.routes??[]).entries())
	{
		// Local Node patch level need not equal the hosted one. The emitted client,
		// compiler bytes, runtime, exact results and all other facts still must agree.
		assert.equal(r.typed.node,localNode);assert.match(original.routes[i].typed.node,/^v22\.\d+\.\d+$/u);r.typed.node=original.routes[i].typed.node;
	}
	assert.deepEqual({candidate,suite,verifier,...replay},original);clean();
	if(checked)
	{
		for(const r of replay.rows)
		{
			assert.equal(events.filter(s=>s===r.typed.compilerSha256+"  node_modules/typescript/lib/_tsc.js").length,1);
			assert.ok(events.includes(r.typed.tsc));
			const facts=await checkedCallbackArchive(join(root,"first","records",r.route,"handoff"),suite,r);
			assert.deepEqual(await checkedCallbackArchive(join(root,"second","records",r.route,"handoff"),suite,r),facts);
			r.contract=facts;
		}
	}
	const hosted={run: run.id,job: job.id,attempt: run.run_attempt,conclusion: job.conclusion,upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
	const receipt=canonicalJson({schemaVersion: 1,scope: "installed-npm-"+suite,candidate,verifier,suite,hosted,log: sha256(log),comparison: sha256(raw),...replay});
	await writeFile(output,receipt,{flag: "wx"});console.log(suite+" replay: "+sha256(receipt));
});

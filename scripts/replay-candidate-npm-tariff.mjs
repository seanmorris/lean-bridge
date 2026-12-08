/** @file Reproduce original Tariff handoffs and callers before writing candidate-scoped evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {tariffFiles} from "./lib/candidate-tariff.mjs";
import {inspectTariffPass,replayTariffConsumers} from "./lib/candidate-tariff-replay.mjs";

const verifier="a851a5f9e92220fbca9694c7d479bdc6cb63c397",suite="npm-tariff";
const [checkout,id,dest,zip,...extra]=process.argv.slice(2);assert.ok(checkout && dest && /^[1-9]\d*$/u.test(id) && !extra.length);
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+id);assert.equal(run.id,Number(id));
const job=singleAttemptJob(api,run),list=api("runs/"+id+"/artifacts?per_page=100");assert.equal(list.total_count,1);assert.equal(list.artifacts.length,1);
const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);
const lane={
	run: run.id
	, job: job.id
	, verifier
	, host: "npm"
	, tag: suite
	, only: suite
	, workflow: "candidate-npm-corpus.yml"
	, title: "Installed borrowed and leased Tariff functions in five npm hosts"
	, setup: ["Check out verifier without retained packages","Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once"]
	, execution: "Build and execute installed Tariff functions on both routes"
	, uploadStep: "Retain original Tariff handoffs and installed calls"
	, requireSuccess: true
	, maxMiB: 64
};
checkInstalledSuiteOrigin(lane,suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(events,a);
const sources={};for(const [name,rel] of Object.entries(tariffFiles))
{const path="tests/fixtures/"+rel,b=git("show",candidate+":"+path);assert.deepEqual(await readFile(join(cwd,path)),b);sources[name]=sha256(b);}
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),original=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(original));
	assert.deepEqual(events.filter(s=>s.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	assert.deepEqual([original.candidate,original.verifier,original.sources],[candidate,verifier,sources]);assert.deepEqual(Object.keys(original.rows).sort(),["ordinary","reviewed"]);
	assert.match(original.toolchain.node,/^v22\.\d+\.\d+$/u);assert.match(original.toolchain.playwright,/^\d+\.\d+\.\d+$/u);
	const rows=[];
	for(const route of ["ordinary","reviewed"])
	{
		let first;
		for(const pass of ["first","second"])
		{
			const dir=join(root,route,pass),scratch=await mkdtemp(join(tmpdir(),"lb-tariff-check-"));
			try
			{
				assert.equal(events.filter(s=>s===route+" "+pass+" relocated JS, emitted TS, Chromium, Firefox and WebKit").length,1);
				const result=await inspectTariffPass(dir,route,sources,scratch);
				assert.deepEqual(await readFile(join(dir,"consumers.json")),Buffer.from(canonicalJson(original.rows[route])));
				if(first) assert.deepEqual(result,first);else first=result;
			}
			finally
{await rm(scratch,{recursive: true});}
		}
		const replay=await replayTariffConsumers(join(root,route,"first/handoff"),original.rows[route].report,cwd,original.toolchain);
		rows.push({...first,replay});
	}
	for(const k of ["runtime","runtimeIdentity","main"]) assert.equal(rows[0][k],rows[1][k],k);
	for(const k of ["receipt","sourceTree","component"]) assert.notEqual(rows[0][k],rows[1][k],k);
	clean();const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const compact=canonicalJson({schemaVersion: 1,scope: "installed-npm-tariff",candidate,verifier,hosted,toolchain: original.toolchain,sources,rows,log: sha256(log),comparison: sha256(raw)});
	await writeFile(output,compact,{flag: "wx"});console.log("npm-tariff replay: "+sha256(compact));
});

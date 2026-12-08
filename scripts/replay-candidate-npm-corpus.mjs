/** @file Authenticate one hosted corpus upload before independently checking both builds and author routes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,readFile,realpath,rm,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { inspectCallbackSubtypeHostedArtifact,extractCallbackSubtypeHostedArtifact } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { checkCorpusBuild,corpusCandidate,corpusPackages } from "./lib/candidate-npm-corpus.mjs";
import { downloadOwnedCandidateZip } from "./lib/owned-candidate-replay.mjs";

const [verifier,id,output,...extra] = process.argv.slice(2);
assert.match(verifier,/^[a-f0-9]{40}$/u); assert.match(id,/^[1-9]\d*$/u); assert.ok(output && !extra.length);
const repo = "seanmorris/lean-bridge", workflow = ".github/workflows/candidate-npm-corpus.yml";
const jobName = "Installed primitive callbacks, structured callbacks and record fields", tag = "ci/vo1224-npm-corpus/";
const artifactPrefix = "candidate-npm-corpus-"+corpusCandidate;
const api = path=>execFileSync("gh",["api","--hostname","github.com","repos/"+repo+"/actions/"+path],{timeout: 90000,maxBuffer: 12<<20});
const runRaw = api("runs/"+id), run = JSON.parse(runRaw);
assert.equal(String(run.id),id); assert.equal(run.event,"create"); assert.equal(run.head_sha,verifier);
assert.equal(run.path,workflow); assert.equal(run.head_branch,tag+verifier); assert.equal(run.conclusion,"success");
const jobs = JSON.parse(api("runs/"+id+"/attempts/"+run.run_attempt+"/jobs?per_page=100"));
const uploads = JSON.parse(api("runs/"+id+"/artifacts?per_page=100"));
assert.equal(jobs.total_count,1); assert.equal(uploads.total_count,1);
const jobRaw = api("jobs/"+jobs.jobs[0].id), job = JSON.parse(jobRaw);
const artifactRaw = api("artifacts/"+uploads.artifacts[0].id), artifact = JSON.parse(artifactRaw);
assert.equal(job.id,jobs.jobs[0].id); assert.equal(job.name,jobName); assert.equal(job.run_attempt,run.run_attempt);
assert.equal(job.run_id,run.id); assert.equal(job.conclusion,"success");
for(const step of ["Check out the immutable PR candidate separately","Run the unmodified candidate consumers twice in fresh directories","Retain only original handoffs, TAP and installed reports"])
	assert.deepEqual(job.steps.filter(s=>s.name===step).map(s=>s.conclusion),["success"]);
assert.equal(artifact.id,uploads.artifacts[0].id); assert.equal(artifact.name,artifactPrefix+"-"+verifier);
assert.ok(artifact.size_in_bytes>0 && artifact.size_in_bytes<=128*1024**2);
assert.ok(Date.parse(job.started_at)<=Date.parse(artifact.created_at) && Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
await mkdir(output);
const root = await realpath(output), zip = join(root,"artifact.zip"), selected = {"artifact-zip": zip};
for(const [key,raw] of [["run",runRaw],["job",jobRaw],["artifact",artifactRaw]])
{
	selected[key+"-json"] = join(root,key+".json"); await writeFile(selected[key+"-json"],raw,{flag: "wx"});
}
const space = await statfs(root); assert.ok(space.bavail*space.bsize>artifact.size_in_bytes+128*1024**2);
await downloadOwnedCandidateZip(artifact,zip);
const {hostedRun} = await inspectCallbackSubtypeHostedArtifact(selected,{workflow,jobName,artifactPrefix,createTagPrefix: tag});
const listing = execFileSync("/usr/bin/unzip",["-Z","-t",zip],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
const bytes = Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]), spaceTmp = await statfs(tmpdir());
assert.ok(bytes>0 && bytes<=256*1024**2 && spaceTmp.bavail*spaceTmp.bsize>bytes+128*1024**2);
const extracted = await extractCallbackSubtypeHostedArtifact(zip);
try
{
	const gitFile = path=>execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+path],{encoding: "utf8"});
	const results = {}, originals = {};
	for(const fixture of Object.keys(corpusPackages))
	{
		const sources = {
			callables: ["onboarding/callables/Callables.lean","callable-consumers/Npm.lean"]
			, "structured-callables": ["onboarding/structured-callables/Structured.lean","structured-callable-consumers/Npm.lean"]
			, records: ["onboarding/npm-records/Records.lean"]
		};
		const callers = {
			callables: ["callable-consumers/npm.mjs"]
			, "structured-callables": ["callable-consumers/npm.mjs","structured-callable-consumers/npm.mjs"]
			, records: ["record-consumers/npm.mjs"]
		};
		originals[fixture] = {};
		for(const pass of ["first","second"])
		{
			const folder = join(extracted.root,fixture,pass);
			const rows = await checkCorpusBuild(folder,fixture);
			for(const row of rows)
			{
				assert.equal(row.sourceSha256,sha256(sources[fixture].map(gitFile).join("\n")));
				assert.equal(row.consumerSha256,sha256(callers[fixture].map(gitFile).join("\n")));
			}
			originals[fixture][pass] = {tap: sha256(await readFile(join(folder,"run.tap"))),report: sha256(await readFile(join(folder,"npm/report.json")))};
			if(pass==="first") results[fixture] = rows; else assert.deepEqual(rows,results[fixture]);
		}
	}
	const expected = {candidate: corpusCandidate,verifier,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(expected));
	const raw = canonicalJson({schemaVersion: 1,scope: "npm-primitive-collection-first-batch",...expected,hosted: hostedRun,originals});
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Replayed all three fixtures; receipt SHA-256 "+sha256(raw));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

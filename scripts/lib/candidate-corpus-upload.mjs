/** @file Authenticate one scoped GitHub Actions upload before inspecting any of its records. */
import assert from "node:assert/strict";
import { candidateApiArgs } from "./candidate-gh-api.mjs";
import { execFileSync } from "node:child_process";
import { mkdir,realpath,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractCallbackSubtypeHostedArtifact,inspectCallbackSubtypeHostedArtifact } from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import { downloadOwnedCandidateZip } from "./owned-candidate-replay.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const lanes = {
	"npm-nested-records": ["Four nested checked-record selections from the sparse candidate",100,180,"Build the locked engine and shared Wasm runtime once","Run all four original nested checked-record selections","Retain nested packages, controls and installed reports"]
	, "npm-corpus": ["Installed primitive callbacks, structured callbacks and record fields",128,256,"Run the unmodified candidate consumers twice in fresh directories","Retain only original handoffs, TAP and installed reports"]
	, "nested-checked-record-browser": ["Four nested checked-record selections in Node and three browsers",100,180,"Build the locked component engine","Build the pinned shared Wasm runtime","Require both author routes and both API modes","Preserve complete and partial installed records"]
	, "python-proof": ["Install the original proof wheels on CPython 3.11 and 3.12",1,2,"Install locked checker dependencies","Replay the original upload and run both installed callers","Retain the two-floor receipt and original route reports"]
	, "proof-archives": ["Verify original Maven, WIT and PHP proof archives",2,4,"Install locked checker dependencies","Replay the three original uploads serially","Retain compact replays and original route records"]
	, "python-corpus": ["Installed Python primitive callbacks, structured callbacks and compounds",460,500,"Select CPython 3.11","Select CPython 3.12","Prepare the isolated Python type checker","Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "ruby-corpus": ["Installed Ruby primitive callbacks, structured callbacks and compounds",460,500,"Select MRI Ruby 3.3","Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "npm-fields": ["Installed list, compound, alias, variant and recursive fields",128,256,"Run the unmodified candidate consumers twice in fresh directories","Retain only original handoffs, TAP and installed reports"]
	, "native-delivery": ["Installed C and C++ tasks, cancellation and streams",640,650,"Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "oracle-native": ["One Lean oracle and four installed C, C++, Python and Ruby packages",1250,1280,"Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "dotnet-corpus": ["Installed NuGet primitive callbacks, structured callbacks and compounds",660,700,"Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "rust-corpus": ["Installed Cargo primitive callbacks, structured callbacks and compounds",660,720,"Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "perl-proof": ["Installed CPAN proof erasure across four ABIs and two install modes",180,220,"Verify or build the four Perl toolchains","Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "jvm-corpus": ["Installed Java and Kotlin callbacks and compound values",800,820,"Build twice and run the original Java and Kotlin callers","Retain Maven handoffs and installed caller evidence"]
	, "jvm-structured": ["Installed Java and Kotlin structured callbacks with named documentation examples",800,820,"Build twice and run the original Java and Kotlin callers","Retain Maven handoffs and installed caller evidence"]
};

/**
 * Read an authenticated Actions API response for this repository only.
 *
 * @param path - Repository-relative Actions endpoint.
 */
export const corpusApi = path=>execFileSync("gh",candidateApiArgs(path),{timeout: 90000,maxBuffer: 12<<20});

/**
 * Only the original nested-record workflow may be dispatched on the immutable
 * evidence branch; the other verifiers must run from a tag naming their own SHA.
 *
 * @param lane - Reviewed archive lane.
 * @param verifier - Pinned checkout revision.
 * @param run - Original Actions run.
 */
export function checkCorpusProducer(lane,verifier,run)
{
	assert.ok(Object.hasOwn(lanes,lane)); assert.match(verifier,/^[a-f0-9]{40}$/u);
	const original=lane==="nested-checked-record-browser",tag="ci/vo1224-"+lane+"/";
	const suite=({"npm-nested-records": "npm-corpus","npm-fields": "npm-corpus","jvm-structured": "jvm-corpus","oracle-native": "native-delivery","dotnet-corpus": "native-delivery","rust-corpus": "native-delivery","ruby-corpus": "native-delivery","python-corpus": "native-delivery","perl-proof": "native-delivery"}[lane]??lane);
	const workflow=".github/workflows/"+(original ? lane : "candidate-"+suite)+".yml";
	if(original) assert.equal(verifier,corpusCandidate);
	assert.deepEqual([run.event,run.head_sha,run.path,run.head_branch],[
		original ? "workflow_dispatch" : "create",verifier,workflow
		, original ? "codex/vo1224-engine-inputs" : tag+verifier
	]);
	return {original,tag,workflow,artifactPrefix: original ? lane : "candidate-"+lane+"-"+corpusCandidate};
}

/**
 * Check the workflow, runner, tag, job, steps, upload identity, time bounds and digest.
 * The caller owns the fresh temporary extraction. Keep the original ZIP beside the API records.
 *
 * @param lane - Reviewed Actions workflow suffix.
 * @param verifier - Exact verifier commit which created the tag.
 * @param id - Original hosted run ID.
 * @param output - Fresh retention directory.
 * @param retainedZip - Optional previously downloaded ZIP. Recheck it against fresh GitHub metadata.
 * @param jvmDiagnostic - Only the authenticated 48000637237 failure, for independent per-fixture inspection.
 */
export async function openCorpusUpload(lane,verifier,id,output,retainedZip = null,jvmDiagnostic = false)
{
	assert.match(verifier,/^[a-f0-9]{40}$/u); assert.match(id,/^[1-9]\d*$/u);
	assert.ok(Object.hasOwn(lanes,lane));
	const [jobName,zipMiB,unpackedMiB,...steps] = lanes[lane];
	if(jvmDiagnostic) assert.deepEqual([lane,id,verifier],["jvm-corpus","48000637237","51db65b21469e44bde5e583cd50fbfbfb60e521f"]);
	const conclusion = jvmDiagnostic ? "failure" : "success";
	const runRaw = corpusApi("runs/"+id), run = JSON.parse(runRaw);
	const {original,tag,workflow,artifactPrefix}=checkCorpusProducer(lane,verifier,run);
	assert.equal(String(run.id),id); assert.equal(run.conclusion,conclusion);
	const jobs = JSON.parse(corpusApi("runs/"+id+"/attempts/"+run.run_attempt+"/jobs?per_page=100"));
	const uploads = JSON.parse(corpusApi("runs/"+id+"/artifacts?per_page=100"));
	assert.equal(jobs.total_count,1); assert.equal(uploads.total_count,1);
	const jobRaw = corpusApi("jobs/"+jobs.jobs[0].id), job = JSON.parse(jobRaw);
	const artifactRaw = corpusApi("artifacts/"+uploads.artifacts[0].id), artifact = JSON.parse(artifactRaw);
	assert.equal(job.id,jobs.jobs[0].id); assert.equal(job.name,jobName); assert.equal(job.run_attempt,run.run_attempt);
	assert.equal(job.run_id,run.id); assert.equal(job.conclusion,conclusion);
	if(jvmDiagnostic) assert.deepEqual([job.id,artifact.id,artifact.digest],[147254619031,16141144461,"sha256:a7fdf81f4315d8a6a21fcfc7a309c7b09ea199ece5e58f1181a1362edd484071"]);
	for(const step of [original ? "Check out the exact revision and original evidence history" : "Check out the immutable PR candidate separately",...steps])
		assert.deepEqual(job.steps.filter(s=>s.name===step).map(s=>s.conclusion),[jvmDiagnostic && step===steps[0] ? "failure" : "success"]);
	assert.equal(artifact.id,uploads.artifacts[0].id); assert.equal(artifact.name,artifactPrefix+"-"+verifier);
	assert.ok(artifact.size_in_bytes>0 && artifact.size_in_bytes<=zipMiB*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(artifact.created_at) && Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
	await mkdir(output);
	const root = await realpath(output), zip = retainedZip ? await realpath(retainedZip) : join(root,"artifact.zip"), selected = {"artifact-zip": zip};
	for(const [key,raw] of [["run",runRaw],["job",jobRaw],["artifact",artifactRaw]])
	{
		selected[key+"-json"] = join(root,key+".json"); await writeFile(selected[key+"-json"],raw,{flag: "wx"});
	}
	if(!retainedZip)
	{
		const space = await statfs(root); assert.ok(space.bavail*space.bsize>artifact.size_in_bytes+128*1024**2);
		await downloadOwnedCandidateZip(artifact,zip);
	}
	const {hostedRun} = await inspectCallbackSubtypeHostedArtifact(selected,{
		workflow,jobName,artifactPrefix
		, ...original ? {} : {createTagPrefix: tag}
		, ...jvmDiagnostic ? {conclusions: {run: "failure",job: "failure"}} : {}
	});
	const listing = execFileSync("/usr/bin/unzip",["-Z","-t",zip],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
	const bytes = Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]), spaceTmp = await statfs(tmpdir());
	assert.ok(bytes>0 && bytes<=unpackedMiB*1024**2 && spaceTmp.bavail*spaceTmp.bsize>bytes+128*1024**2,"Insufficient temporary disk or unexpected upload size");
	const extracted = await extractCallbackSubtypeHostedArtifact(zip);
	return {root,extracted,hostedRun};
}

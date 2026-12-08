/** @file Authenticate one scoped GitHub Actions upload before inspecting any of its records. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,realpath,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractCallbackSubtypeHostedArtifact,inspectCallbackSubtypeHostedArtifact } from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import { downloadOwnedCandidateZip } from "./owned-candidate-replay.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const lanes = {
	"npm-corpus": ["Installed primitive callbacks, structured callbacks and record fields",128,256,"Run the unmodified candidate consumers twice in fresh directories","Retain only original handoffs, TAP and installed reports"]
	, "npm-fields": ["Installed list, compound, alias, variant and recursive fields",128,256,"Run the unmodified candidate consumers twice in fresh directories","Retain only original handoffs, TAP and installed reports"]
	, "native-delivery": ["Installed C and C++ tasks, cancellation and streams",640,650,"Build twice and replay with downstream tools only","Retain original archives and installed caller evidence"]
	, "jvm-corpus": ["Installed Java and Kotlin callbacks and compound values",800,820,"Build twice and run the original Java and Kotlin callers","Retain Maven handoffs and installed caller evidence"]
};

/**
 * Read an authenticated Actions API response for this repository only.
 *
 * @param path - Repository-relative Actions endpoint.
 */
export const corpusApi = path=>execFileSync("gh",["api","--hostname","github.com","repos/seanmorris/lean-bridge/actions/"+path],{timeout: 90000,maxBuffer: 12<<20});

/**
 * Check the workflow, runner, tag, job, steps, upload identity, time bounds and digest.
 * The caller owns the fresh temporary extraction. Keep the original ZIP beside the API records.
 *
 * @param lane - Reviewed Actions workflow suffix.
 * @param verifier - Exact verifier commit which created the tag.
 * @param id - Original hosted run ID.
 * @param output - Fresh retention directory.
 * @param retainedZip - Optional previously downloaded ZIP. Recheck it against fresh GitHub metadata.
 */
export async function openCorpusUpload(lane,verifier,id,output,retainedZip = null)
{
	assert.match(verifier,/^[a-f0-9]{40}$/u); assert.match(id,/^[1-9]\d*$/u);
	assert.ok(Object.hasOwn(lanes,lane));
	const [jobName,zipMiB,unpackedMiB,...steps] = lanes[lane];
	const workflow = ".github/workflows/candidate-"+(lane==="npm-fields" ? "npm-corpus" : lane)+".yml", tag = "ci/vo1224-"+lane+"/";
	const artifactPrefix = "candidate-"+lane+"-"+corpusCandidate;
	const runRaw = corpusApi("runs/"+id), run = JSON.parse(runRaw);
	assert.equal(String(run.id),id); assert.equal(run.event,"create"); assert.equal(run.head_sha,verifier);
	assert.equal(run.path,workflow); assert.equal(run.head_branch,tag+verifier); assert.equal(run.conclusion,"success");
	const jobs = JSON.parse(corpusApi("runs/"+id+"/attempts/"+run.run_attempt+"/jobs?per_page=100"));
	const uploads = JSON.parse(corpusApi("runs/"+id+"/artifacts?per_page=100"));
	assert.equal(jobs.total_count,1); assert.equal(uploads.total_count,1);
	const jobRaw = corpusApi("jobs/"+jobs.jobs[0].id), job = JSON.parse(jobRaw);
	const artifactRaw = corpusApi("artifacts/"+uploads.artifacts[0].id), artifact = JSON.parse(artifactRaw);
	assert.equal(job.id,jobs.jobs[0].id); assert.equal(job.name,jobName); assert.equal(job.run_attempt,run.run_attempt);
	assert.equal(job.run_id,run.id); assert.equal(job.conclusion,"success");
	for(const step of ["Check out the immutable PR candidate separately",...steps])
		assert.deepEqual(job.steps.filter(s=>s.name===step).map(s=>s.conclusion),["success"]);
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
	const {hostedRun} = await inspectCallbackSubtypeHostedArtifact(selected,{workflow,jobName,artifactPrefix,createTagPrefix: tag});
	const listing = execFileSync("/usr/bin/unzip",["-Z","-t",zip],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
	const bytes = Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]), spaceTmp = await statfs(tmpdir());
	assert.ok(bytes>0 && bytes<=unpackedMiB*1024**2 && spaceTmp.bavail*spaceTmp.bsize>bytes+128*1024**2,"Insufficient temporary disk or unexpected upload size");
	const extracted = await extractCallbackSubtypeHostedArtifact(zip);
	return {root,extracted,hostedRun};
}

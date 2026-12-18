/** @file Bind an IO original to the exact producer, toolchain setup and successful installed-consumer step. */
import assert from "node:assert/strict";
import { nativeIoSuites } from "./candidate-native-io.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const nativeIoOrigin={verifier: "716ea0bbc64f69dae03ce7e48ab55356c4dfbcca",run: 48069626314,job: 147488683086};
const rustOrigin={verifier: "c749349659d92772c670017390df1b70c1f4dd21",run: 48072888639,job: 147500129486};
/**
 * Six original selections passed. Rust has its own producer with a prepared offline registry.
 *
 * @param suite - Exact installed consumer selection.
 */
export const ioProducer=suite=>suite==="journal-rust" ? rustOrigin : nativeIoOrigin;
/**
 * A red sibling may retain partial files. Neither those nor a successful upload
 * alone qualify as evidence of a successful installed consumer.
 *
 * @param suite - Selected IO suite.
 * @param run - Original Actions run metadata.
 * @param job - Original producer job with individual step results.
 * @param artifact - Original, nonexpired ZIP metadata.
 */
export function assertNativeIoOrigin(suite,run,job,artifact)
{
	assert.ok(Object.hasOwn(nativeIoSuites,suite));
	const {verifier,run: id,job: jobId}=ioProducer(suite),repo="seanmorris/lean-bridge",rust=suite==="journal-rust",lane=rust ? "journal-rust" : "native-io";
	assert.deepEqual([run.id,job.run_id,job.id,artifact.workflow_run.id],[id,id,jobId,id]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.event,run.path],[repo,repo,"create",".github/workflows/candidate-"+lane+".yml"]);
	assert.deepEqual([run.head_sha,job.head_sha,artifact.workflow_run.head_sha,run.head_branch],[verifier,verifier,verifier,"ci/vo1224-"+lane+"/"+verifier]);
	assert.deepEqual([run.status,job.status,run.run_attempt,job.run_attempt,run.conclusion],["completed","completed",1,1,job.conclusion]);
	assert.ok((rust ? ["success"] : ["success","failure"]).includes(job.conclusion));assert.equal(job.name,rust ? "Installed Rust Journal with locked offline dependencies" : "Installed native IO and two-package failure semantics");assert.ok(job.labels.includes("ubuntu-24.04"));
	const extra={"journal-python311": "Select CPython 3.11.18","journal-python312": "Select CPython 3.12.16","journal-rust": "Install pinned Rust 1.90.0"};
	for(const name of ["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native tooling",...extra[suite] ? [extra[suite]] : [],...rust ? ["Prepare the locked offline Cargo registry"] : [],"Verify "+suite+" packages","Retain "+suite+" originals"])
		assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>[s.status,s.conclusion]),[["completed","success"]],name);
	assert.deepEqual([artifact.name,artifact.expired],["candidate-"+suite+"-"+corpusCandidate+"-"+verifier,false]);
	assert.ok(Number.isSafeInteger(artifact.id) && artifact.id>0 && Number.isSafeInteger(artifact.size_in_bytes) && artifact.size_in_bytes>0 && artifact.size_in_bytes<=256*1024**2);
	assert.match(artifact.digest,/^sha256:[0-9a-f]{64}$/u);assert.ok(Date.parse(job.started_at)<=Date.parse(artifact.created_at) && Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
}

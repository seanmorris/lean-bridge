/** @file Authenticate the single serial native fields job and the exact step and upload for one selection. */
import assert from "node:assert/strict";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const nativeFieldOrigin={verifier: "cafe31e9ab5a58559df364e6a9d8677cc83617b4",run: 48062081279,job: 147462474719};
export const jvmFieldOrigin={verifier: "ef950037f191da978850bdc57ad005890311cdfc",run: 48065594161,job: 147474663349};
export const nativeFieldSteps={"native-collections": "Build and execute copied native records twice"};
export const jvmFieldSteps={"jvm-collections": "Build and execute copied Java and Kotlin records twice"};
for(const route of ["ordinary","reviewed"]) for(const mode of ["full","result-only"])
{
	nativeFieldSteps["native-nested-"+route+"-"+mode]="Check native nested "+route+" "+mode;
	jvmFieldSteps["jvm-nested-"+route+"-"+mode]="Check JVM nested "+route+" "+mode;
}

/**
 * Upload success cannot substitute for test success. A red sibling doesn't erase the selected green step.
 *
 * @param suite - Exact named upload suffix.
 * @param run - Original Actions run metadata.
 * @param job - Producer job record with all step outcomes.
 * @param a - Selected original artifact.
 */
export function assertNativeFieldOrigin(suite,run,job,a)
{
	const jvm=Object.hasOwn(jvmFieldSteps,suite),prefix=jvm ? "jvm" : "native",steps=jvm ? jvmFieldSteps : nativeFieldSteps,lane=jvm ? jvmFieldOrigin : nativeFieldOrigin;
	assert.ok(Object.hasOwn(steps,suite));const {verifier: v}=lane,repo="seanmorris/lean-bridge";
	assert.deepEqual([run.id,job.run_id,job.id],[lane.run,lane.run,lane.job]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.path,run.event],[repo,repo,".github/workflows/candidate-"+prefix+"-fields.yml","create"]);
	assert.deepEqual([run.head_sha,job.head_sha,run.head_branch],[v,v,"ci/vo1224-"+prefix+"-fields/"+v]);
	assert.deepEqual([run.status,job.status,run.run_attempt,job.run_attempt,run.conclusion],["completed","completed",1,1,job.conclusion]);
	assert.ok(["success","failure"].includes(job.conclusion));assert.equal(job.name,"Installed "+(jvm ? "Java and Kotlin" : "C and C++")+" scalar and checked record fields");assert.ok(job.labels.includes("ubuntu-24.04"));
	for(const s of ["Check out the verifier","Check out the immutable candidate",...jvm ? ["Run actions/setup-java@v4","Install the pinned Lean, Java and Kotlin toolchains"] : ["Install the pinned Lean toolchain and native compilers"],steps[suite],"Retain "+suite+" originals"])
		assert.deepEqual(job.steps.filter(k=>k.name===s).map(k=>k.conclusion),["success"],s);
	assert.deepEqual([a.name,a.workflow_run.id,a.workflow_run.head_sha,a.expired],["candidate-"+suite+"-"+corpusCandidate+"-"+v,run.id,v,false]);
	assert.ok(Number.isSafeInteger(a.id) && a.id>0 && Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=256*1024**2);
	assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}

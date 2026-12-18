/** @file Identify only intact package builds whose deployment step stopped at the known missing schema. */
import assert from "node:assert/strict";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {componentProduct} from "./successor-component-oracle.mjs";

export const componentBuildRun=48872208702,componentProducer="3f1d9828cb21d6d1a34265362e6bce90501e9110";
const repo="seanmorris/lean-bridge",api=path=>JSON.parse(corpusApi(path));
const only=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Authenticate the run, terminal job, success marker and original ZIP before consuming it.
 *
 * @param lib - Shop or Telemetry source library.
 * @param route - Ordinary source or reviewed binding IR.
 */
export function originalComponentUpload(lib,route)
{
	assert.ok(["shop","telemetry"].includes(lib)&&["ordinary-source","reviewed-ir"].includes(route));
	const run=api("runs/"+componentBuildRun),tag="ci/vo1224-successor-component-oracle/"+componentProducer;
	assert.deepEqual([run.id,run.event,run.run_attempt,run.head_sha,run.head_branch,run.path,run.repository.full_name,run.head_repository.full_name],
		[componentBuildRun,"create",1,componentProducer,tag,".github/workflows/successor-component-oracle.yml",repo,repo]);
	const job=only(api("runs/"+run.id+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===lib+" / "+route+" – public Composer and Wasmtime callers"));
	assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[run.id,componentProducer,"completed","failure"]);
	assert.equal(only(job.steps.filter(s=>s.name==="Retain original packages, both receipts and three deployment observations")).conclusion,"success");
	const log=corpusApi("jobs/"+job.id+"/logs").toString("utf8");
	const marker=log.match(new RegExp(lib+"/"+route+" checked: ([a-f0-9]{64})\\r?\\n","u"));
	assert.ok(marker,"Original installed callers did not finish");
	assert.match(log.slice(marker.index),/ERR_MODULE_NOT_FOUND.*Cannot find module '[^'\n]+\/verifier\/schema\/type-surface\.schema\.json'/u);
	const artifact=api("artifacts/"+only(api("runs/"+run.id+"/artifacts?per_page=100").artifacts.filter(a=>a.name==="component-"+lib+"-"+route+"-"+componentProduct)).id);
	assert.deepEqual([artifact.expired,artifact.workflow_run.id,artifact.workflow_run.head_sha,artifact.workflow_run.head_branch,artifact.workflow_run.repository_id,artifact.workflow_run.head_repository_id],
		[false,run.id,componentProducer,tag,run.repository.id,run.repository.id]);
	return {artifact,identity: {run: run.id,attempt: 1,job: job.id,upload: artifact.id,bytes: artifact.size_in_bytes,digest: artifact.digest,comparison: marker[1]}};
}

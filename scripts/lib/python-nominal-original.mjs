/** @file Authenticate Python's full nineteen-base nominal Subtype releases without borrowing another runtime's API. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
export const pythonNominalOriginalHash="c591938783d5ac12bff2920c0d2d29f966737847722c512ea076443d9e8da204";
export const pythonNominalRoutes=["ordinary","reviewed"];
/** Read the independently checked original four selections; only the full APIs can qualify an input case. */
export function pythonNominalOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/nominal-subtype-python.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),pythonNominalOriginalHash);assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.schemaVersion,r.scope,r.candidate],[1,"nominal-primitive-subtype-python",corpusCandidate]);assert.deepEqual(r.routes.map(x=>[x.route,x.mode]),pythonNominalRoutes.flatMap(route=>["full","result-only"].map(mode=>[route,mode])));return r;
}
/** Authenticate the terminal first attempt, exact dispatch, both Python setups and original ZIP upload event. */
export function fetchPythonNominalOriginal()
{
	const old=pythonNominalOriginal(),h=old.hosted,api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+h.runId),job=singleAttemptJob(api,run),a=api("artifacts/"+h.artifact.id),list=api("runs/"+h.runId+"/artifacts?per_page=100");assert.deepEqual([run.id,run.head_sha,run.event,run.path,run.conclusion,run.repository.full_name,run.head_repository.full_name],[h.runId,corpusCandidate,"workflow_dispatch",h.workflow,"success",h.repository,h.repository]);assert.deepEqual([job.id,job.head_sha,job.name,job.conclusion,job.runner_group_name],[h.job.id,corpusCandidate,h.job.name,"success","GitHub Actions"]);assert.ok(job.labels.includes("ubuntu-24.04"));assert.equal(job.runner_name,h.job.runnerName);assert.deepEqual([job.started_at,job.completed_at],[h.job.startedAt,h.job.completedAt]);for(const name of ["Select Python 3.11","Select Python 3.12","Require both source routes and API modes on both Python floors","Preserve original and partial installed records"])
	{assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>[s.status,s.conclusion]),[["completed","success"]]);}assert.deepEqual([list.total_count,list.artifacts.length,list.artifacts[0].id],[1,1,h.artifact.id]);assert.deepEqual([a.id,a.name,a.size_in_bytes,a.digest,a.expired,a.workflow_run.id,a.workflow_run.head_sha],[h.artifact.id,h.artifact.name,h.artifact.bytes,h.artifact.apiDigest,false,h.runId,corpusCandidate]);assert.deepEqual([a.created_at,a.expires_at],[h.artifact.createdAt,h.artifact.expiresAt]);assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));checkUploadEvent(events,a);return {old,artifact: a,log: sha256(log)};
}

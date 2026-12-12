/** @file Bind a successful public-name npm suite to its two exact qualification and upload steps. */
import assert from "node:assert/strict";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin,installedArtifactName} from "./candidate-installed-origin.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const exchangeNpmProducer="79216ba65f1fdeb16904e1f5ef1f320e17bceba8";
export const repairedExchangeProducer="78c4b504c90faadbcc1af50bb1d4864c943c1b1a";
export const exchangeNpmSuites=["ticket","tariff","application-callbacks"];
/**
 * Isolate the actual execution step. Two independent suites can legitimately emit the same
 * "ordinary first relocated" message. A sibling must never supply or invalidate that witness.
 *
 * @param events - Timestamp-stripped events from the authenticated job.
 * @param suite - One of the three fixed exchange suites.
 */
export function exchangeSuiteEvents(events,suite)
{
	assert.ok(exchangeNpmSuites.includes(suite));
	const start="##[group]Run bash ../verifier/scripts/run-successor-npm-exchange.sh "+suite;
	assert.equal(events.filter(e=>e===start).length,1,"Expected one execution of "+suite);
	const tail=events.slice(events.indexOf(start)+1),end=tail.findIndex(e=>e.startsWith("##[group]Run "));
	assert.ok(end>=0);assert.equal(tail[end],"##[group]Run actions/upload-artifact@v7");
	return tail.slice(0,end);
}
/**
 * Check suite-local success even if a different suite in this job failed.
 *
 * @param suite - Short, independently selected suite identifier.
 * @param run - Run ID requested by the operator.
 * @param job - Job ID requested by the operator.
 * @param repair - Require the reviewed repaired producer and a successful aggregate job.
 */
export function npmExchangeLane(suite,run,job,repair=false)
{
	assert.ok(exchangeNpmSuites.includes(suite));assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {run,job,tag: (repair?"repaired":"unified")+"-npm-exchange",only: "npm-"+suite,verifier: repair?repairedExchangeProducer:exchangeNpmProducer,artifactProduct: repair?workshopPackageProduct:successorNpmProduct,requireSuccess: repair,independentSuite: true,workflow: "candidate-successor-npm-exchange.yml",title: "Installed "+(repair?"repaired":"successor")+" Ticket and callable fields in five npm hosts",setup: ["Check out the verifier without retained evidence","Check out the exact product","Install the pinned tools and check the public exchange callers","Build the locked engine and shared Wasm runtime once"],execution: "Qualify "+suite+" from installed npm packages",uploadStep: "Retain "+suite+" builds and public-name calls",maxMiB: 80};
}
/**
 * Accept exactly the artifacts for successful suites. A skipped upload cannot be replaced by a sibling.
 *
 * @param lane - Selected identity.
 * @param run - GitHub run metadata.
 * @param job - Sole, terminal first-attempt job.
 * @param page - Complete artifact list from the run.
 * @param siblings - All suite lanes defined by the immutable workflow.
 */
export function npmExchangeArtifact(lane,run,job,page,siblings=exchangeNpmSuites.map(s=>npmExchangeLane(s,lane.run,lane.job,lane.verifier===repairedExchangeProducer)))
{
	assert.equal(job.runner_group_name,"GitHub Actions");assert.equal(page.total_count,page.artifacts.length);
	const names=[],step=name=>{const hits=job.steps.filter(s=>s.name===name);assert.equal(hits.length,1);return hits[0];};
	assert.ok(siblings.some(l=>l.only===lane.only&&l.verifier===lane.verifier));
	for(const l of siblings)
	{
		const check=step(l.execution),upload=step(l.uploadStep);
		assert.ok(check.number<upload.number);if(upload.conclusion==="success")
		{assert.equal(check.conclusion,"success");names.push(installedArtifactName(l,l.only));}
	}
	assert.deepEqual(page.artifacts.map(a=>a.name).sort(),names.sort());
	if(lane.verifier===repairedExchangeProducer||lane.requireAllUploads===true)
	{
		assert.deepEqual(names,siblings.map(l=>installedArtifactName(l,l.only)).sort());
		assert.equal(new Set(page.artifacts.map(a=>a.id)).size,siblings.length);
	}
	const a=page.artifacts.find(v=>v.name===installedArtifactName(lane,lane.only));assert.ok(a);
	checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
	const ordered=[...lane.setup,lane.execution,lane.uploadStep].map(name=>step(name).number);assert.deepEqual(ordered,[...ordered].sort((x,y)=>x-y));
	assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);return a;
}
/**
 * Authenticate the selected ZIP and terminal upload from GitHub before downloading it.
 *
 * @param lane - Immutable workflow and selected original job.
 * @param siblings - Optional alternative suite family from the reviewed workflow.
 */
export function npmExchangeOriginal(lane,siblings)
{
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
	const found=npmExchangeArtifact(lane,run,job,api("runs/"+lane.run+"/artifacts?per_page=100"),siblings),a=api("artifacts/"+found.id);
	for(const k of ["id","name","size_in_bytes","digest","expired","workflow_run"])assert.deepEqual(a[k],found[k]);
	const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);return {a,job,log,events};
}

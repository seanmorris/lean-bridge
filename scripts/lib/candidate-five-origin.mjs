/** @file Authenticate the single terminal hosted npm package producer and its own logged upload. */
import assert from "node:assert/strict";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";

export const fiveProducers={
	"npm-ledger": {verifier: "f1a5533f0cd0b52c861aa480206c6542297cde06",run: 48138240896,job: 147732451062,title: "Installed synchronous Ledger IO and errors in five npm hosts",execution: "Build and execute both Ledger authors and five downstream clients",uploadStep: "Retain original Ledger archives and downstream results"}
	, "managed-null-replay": {verifier: "cc659da7df0b60f53f7b3147dfc2f322f29d1c3e",run: 48146360679,job: 147761303671,workflow: "candidate-managed-null-replay.yml",title: "Install the original JARs and NuGet packages without Lean",setup: ["Check out the archive verifier","Check out the original downstream callers","Install pinned downstream tools only"],execution: "Reinstall and execute all three relocated consumer languages",uploadStep: "Retain only the independent observations"}
	, "npm-ledger-faults": {verifier: "0353df1b5667e478707109ab58fe489f859c3abb",run: 48144000975,job: 147752896714,workflow: "candidate-npm-ledger-faults.yml",title: "Exercise installed Ledger retirement in five downstream hosts",setup: ["Check out the downstream verifier and callers","Check out the pinned consumer installation helpers","Install the pinned clients and browser engines"],execution: "Verify the original archives and execute the relocated clients",uploadStep: "Retain the client observations and original archive identities"}
	, "npm-fin-callbacks": {verifier: "7ea05bde264abc5dcb2e3b3a5f42bcc6724ff965",run: 48135960150,job: 147724382423,title: "Installed bounded values and callback replies in five npm hosts",execution: "Build and execute bounded values and callback replies",uploadStep: "Retain original bounded callback packages and installed calls"}
	, "npm-tariff": {verifier: "a851a5f9e92220fbca9694c7d479bdc6cb63c397",run: 48107510719,job: 147623174135,title: "Installed borrowed and leased Tariff functions in five npm hosts",execution: "Build and execute installed Tariff functions on both routes",uploadStep: "Retain original Tariff handoffs and installed calls"}
	, "npm-ticket": {verifier: "c2de1ca240cfd1d63094a1b85ae9fff874b80b27",run: 48111309744,job: 147636778355,title: "Installed Ticket and incoming functions in five npm hosts",execution: "Build and execute installed Ticket and incoming functions",uploadStep: "Retain original Ticket handoffs and both installed clients"}
	, "npm-specializations": {verifier: "834a27bfe149091732586e953699f617fc7208e8",run: 48114118021,job: 147646758912,title: "Installed finite Lean specializations in five npm hosts",execution: "Build and execute the finite specialization signatures",uploadStep: "Retain original specialization packages and installed calls"}
	, "npm-application-callbacks": {verifier: "a3b1a15dd39c5f17737a9ebdb9e280900b82e70e",run: 48116335929,job: 147654636149,title: "Installed host callback forwarding in five npm hosts",execution: "Build and execute installed Tariff functions on both routes",uploadStep: "Retain original Tariff handoffs and installed calls"}
	, "npm-workshop-objects": {verifier: "4b3315331df47f1d045805d1b807b3bc80279035",run: 48122003415,job: 147674824930,title: "Installed application objects in five npm hosts",workflow: "candidate-npm-workshop-objects.yml",setup: ["Check out the verifier and fixed author review","Check out the immutable candidate","Verify author inputs and install the pinned browser and build tools","Prepare the pthread runtime and its closed Init inputs"],execution: "Build both routes twice and run five source-free Workshop clients",uploadStep: "Retain authenticated npm handoffs and object identity observations"}
};

/**
 * Tie the original ZIP to its comparison step and final upload without accepting a sibling.
 *
 * @param suite - Exact selected package workflow.
 * @param id - Explicit candidate producer run ID.
 */
export function fiveOriginal(suite,id)
{
	const producer=fiveProducers[suite];assert.ok(producer);assert.equal(Number(id),producer.run);
	const lane={
		run: producer.run
		, job: producer.job
		, verifier: producer.verifier
		, host: "npm"
		, tag: suite
		, only: suite
		, workflow: producer.workflow??"candidate-npm-corpus.yml"
		, title: producer.title
		, setup: producer.setup??["Check out verifier without retained packages","Check out the immutable PR candidate separately","Install the candidate's pinned build and browser tools","Build the locked engine and shared Wasm runtime once"]
		, execution: producer.execution
		, uploadStep: producer.uploadStep
		, requireSuccess: true
		, maxMiB: 64
	};
	return readFiveOriginal(lane,suite);
}
/**
 * Both products require a successful first attempt, exactly one upload and its terminal log digest.
 *
 * @param lane - Expected immutable tag, product, verifier, run, job and step names.
 * @param suite - Expected uploaded package suite.
 */
export function readFiveOriginal(lane,suite)
{
	const id=lane.run;assert.ok([id,lane.job].every(n=>Number.isSafeInteger(n)&&n>0));
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+id);assert.equal(run.id,id);
	const job=singleAttemptJob(api,run),list=api("runs/"+id+"/artifacts?per_page=100");assert.equal(list.total_count,1);assert.equal(list.artifacts.length,1);
	const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);
	for(const k of ["name","size_in_bytes","digest","workflow_run"])assert.deepEqual(a[k],list.artifacts[0][k]);
	checkInstalledSuiteOrigin(lane,suite,run,job,a);
	const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);
	return {a,lane,run,job,log,events};
}

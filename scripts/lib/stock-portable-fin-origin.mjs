/** @file Authenticate the original finite-argument and optional-reply lanes, or their joint repaired producer. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sha256} from "../../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./candidate-actions-upload.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const portableFinVerifier="b8cd56c5fc5f1d58f4f43d6ba930e21a3c3c344e";
const pins={"language-fin": "c95c4f6118007781d02cb9a9407257033fb1ecd8b24c7fab3838ab41387dacaf","option-fin": "0d6ab1d3b12d4aa7a325f8513a1153eff0d5cc0ad423ac9bf4d820d5eabc86cf"};
/**
 * Read the original portable Fin producer control.
 *
 * @param suite - Selected application or signature suite.
 */
export function portableFinBaseline(suite)
{
	const lane=finReplayLane(suite),raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+suite+".json",import.meta.url));assert.equal(sha256(raw),pins[suite]);
	const old=JSON.parse(raw);assert.deepEqual([old.candidate,old.verifier,old.hosted.run,old.hosted.job,old.hosted.attempt,old.hosted.conclusion],
		[corpusCandidate,lane.verifier,lane.run,lane.job,1,"success"]);return old;
}
/**
 * Select the Fin producer for the author route and release.
 *
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param repaired - Use the repaired producer instead of the original control.
 */
export function portableFinOrigin(suite,route,repaired)
{
	assert.ok(["ordinary","reviewed"].includes(route));const old=portableFinBaseline(suite),base=finReplayLane(suite),repair=Boolean(repaired),reply=suite==="option-fin";
	const {run: id,job: jobId}=repaired||base,verifier=repair?portableFinVerifier:base.verifier;
	assert.ok([id,jobId].every(v=>Number.isSafeInteger(v)&&v>0));const api=p=>JSON.parse(corpusApi(p));
	const run=api("runs/"+id),job=singleAttemptJob(api,run),list=api("runs/"+id+"/artifacts?per_page=100");assert.equal(job.id,jobId);assert.equal(list.total_count,2);
	const names=repair?["language-fin","option-fin"].map(s=>s+"-"+workshopPackageProduct+"-"+verifier)
		:["ordinary","reviewed"].map(r=>"candidate-"+suite+"-"+r+"-"+corpusCandidate+"-"+verifier);
	assert.deepEqual(list.artifacts.map(a=>a.name).sort(),names.sort());const key=repair?suite:suite+"-"+route;
	const name=repair?suite+"-"+workshopPackageProduct+"-"+verifier:"candidate-"+key+"-"+corpusCandidate+"-"+verifier;
	const entry=list.artifacts.find(a=>a.name===name),upload=api("artifacts/"+entry.id);assert.equal(entry.id,upload.id);
	const spec=repair?{
		tag: "repaired-portable-fin"
		, workflow: "repaired-portable-fin.yml"
		, title: "Install both bounded callback contracts by public package name"
		, setup: ["Check out verifier, submitted contracts and downstream clients","Check out repaired product without historical evidence","Verify the four author inputs before installing downstream toolchains","Install pinned producer and downstream tools"]
		, execution: reply?"Build twice per author and install application-produced optional bounded replies":"Build twice per author and install bounded callback arguments"
		, uploadStep: reply?"Retain bounded reply packages and applications":"Retain bounded argument packages and applications"
		, artifactPrefix: "",artifactProduct: workshopPackageProduct,maxMiB: 420}
		:{
			tag: suite
			, workflow: "candidate-language-fin.yml"
			, title: "Installed bounded callbacks on two CPythons, MRI and Rust"
			, setup: ["Check out the verifier and boundary clients","Check out the immutable candidate","Verify author inputs and install pinned Lean and Rust"]
			, execution: "Build both canonical routes twice and run the relocated Fin clients"
			, uploadStep: "Retain "+route+" Fin packages and installed clients"
			, maxMiB: 205};
	checkInstalledSuiteOrigin({...spec,verifier,run: id,job: jobId,only: key,requireSuccess: true},key,run,job,upload);
	const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,upload);const pin={id: upload.id,bytes: upload.size_in_bytes,digest: upload.digest};
	if(!repair)assert.deepEqual([pin,sha256(log)],[old.hosted.uploads[route],old.log]);
	return {events,upload,maxMiB: spec.maxMiB,origin: {run: id,job: jobId,attempt: 1,verifier,log: sha256(log),upload: pin}};
}

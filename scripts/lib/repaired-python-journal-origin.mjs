/** @file Bind the Python Journal compiler job to all four ordered author/ABI groups and original uploads. */
import assert from "node:assert/strict";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {pythonJournalAbis,pythonJournalRoutes} from "./python-journal-original.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPythonJournalProducer={verifier: "42dbd0ae40d9793ff41ba0d15b23f24b50842bb7",run: 49255274121,job: 151535207561};
export const pythonJournalGroups=pythonJournalAbis.flatMap(abi=>pythonJournalRoutes.map(route=>abi+"-"+route));
export const pythonJournalOriginSpec={
	verifier: repairedPythonJournalProducer.verifier
	, groups: pythonJournalGroups
	, workflow: "repaired-python-journal.yml"
	, tag: "ci/vo1224-repaired-python-journal/"
	, title: "Build both Python IO wheel pairs twice on both ABIs"
	, start: "clean native Python Journal compiler build"
	, finish: "Verified eight Python Journal compiler builds across both required ABIs: "
	, steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Python IO sources and prepare pinned Lean","Capture both cold Python IO builds per author and ABI",...pythonJournalGroups.map(g=>"Retain "+g+" Python IO archives and both captures")]
	, uploads: Object.fromEntries(pythonJournalGroups.map(g=>[g,["python-journal-builds-"+g+"-"+product+"-",128]]))
};
/** Authenticate original first-attempt Actions metadata, all eight ordered cold builds and all four original uploads. */
export function fetchRepairedPythonJournalOrigin()
{
	const origin=fetchCandidateTrialOrigin(pythonJournalOriginSpec,{run: repairedPythonJournalProducer.run,job: repairedPythonJournalProducer.job}),job=JSON.parse(corpusApi("jobs/"+repairedPythonJournalProducer.job));checkPythonJournalSetupSteps(job.steps);return origin;
}
/**
 * Both ABI setup actions have the same runner-generated label; require exactly two successful terminal steps.
 *
 * @param steps - Actual first-attempt job steps.
 */
export function checkPythonJournalSetupSteps(steps)
{
	assert.deepEqual(steps.filter(s=>s.name==="Run actions/setup-python@v6").map(s=>[s.status,s.conclusion]),[["completed","success"],["completed","success"]]);
}
/**
 * Keep the checked original upload identities together with their ordered compiler log.
 *
 * @param origin - Authenticated terminal producer metadata.
 */
export function pythonJournalRepairedProvenance(origin)
{
	const p=repairedPythonJournalProducer;assert.deepEqual(origin.hosted,{run: p.run,job: p.job,attempt: 1});assert.deepEqual(Object.keys(origin.uploads).sort(),[...pythonJournalGroups].sort());return {kind: "authenticated-repaired-producer",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([g,a])=>[g,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))};
}

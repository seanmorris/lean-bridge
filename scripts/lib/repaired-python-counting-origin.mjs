/** @file Authenticate all four repaired Counting author/ABI uploads and the original eight-build log. */
import assert from "node:assert/strict";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {pythonCountingAbis,pythonCountingRoutes} from "./python-counting-original.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPythonCountingProducer={verifier: "b188c0a07445217c34711a6fb0d10365e1874b7a",run: 49260629031,job: 151553405409};
export const pythonCountingGroups=pythonCountingAbis.flatMap(abi=>pythonCountingRoutes.map(route=>abi+"-"+route));
export const pythonCountingOriginSpec={
	verifier: repairedPythonCountingProducer.verifier
	, groups: pythonCountingGroups
	, workflow: "repaired-python-counting.yml"
	, tag: "ci/vo1224-repaired-python-counting/"
	, title: "Build both Python iterator wheel pairs twice on both ABIs"
	, start: "clean native Python Counting compiler build"
	, finish: "Verified eight Python Counting compiler builds across both required ABIs: "
	, steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Python iterator sources and prepare pinned Lean","Capture both cold Python iterator builds per author and ABI",...pythonCountingGroups.map(g=>"Retain "+g+" Python iterator archives and both captures")]
	, uploads: Object.fromEntries(pythonCountingGroups.map(g=>[g,["python-counting-builds-"+g+"-"+product+"-",128]]))
};
/** Authenticate the original terminal first-attempt job and all eight ordered cold builds and uploads. */
export function fetchRepairedPythonCountingOrigin()
{
	const p=repairedPythonCountingProducer,origin=fetchCandidateTrialOrigin(pythonCountingOriginSpec,{run: p.run,job: p.job}),job=JSON.parse(corpusApi("jobs/"+p.job));assert.deepEqual(job.steps.filter(s=>s.name==="Run actions/setup-python@v6").map(s=>[s.status,s.conclusion]),[["completed","success"],["completed","success"]]);return origin;
}
/**
 * Retain the authenticated original upload identities, not metadata supplied by an installed receipt.
 *
 * @param origin - Authenticated terminal producer details.
 */
export function pythonCountingRepairedProvenance(origin)
{
	const p=repairedPythonCountingProducer;assert.deepEqual(origin.hosted,{run: p.run,job: p.job,attempt: 1});assert.deepEqual(Object.keys(origin.uploads).sort(),[...pythonCountingGroups].sort());return {kind: "authenticated-repaired-producer",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([g,a])=>[g,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))};
}

/** @file Authenticate the original first-attempt repaired Python nominal cold builds and their own uploads. */
import assert from "node:assert/strict";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {pythonNominalRoutes} from "./python-nominal-original.mjs";
export const repairedPythonNominalProducer={verifier: "eecc0ed551e0f09cc8677c405b796111172cf8b0",run: 49271309068,job: 151589993392};
const p=repairedPythonNominalProducer;
export const pythonNominalOriginSpec={
	verifier: p.verifier
	, groups: pythonNominalRoutes
	, workflow: "repaired-python-nominal.yml"
	, tag: "ci/vo1224-repaired-python-nominal/"
	, title: "Build both full Python nominal APIs twice"
	, start: "clean native Python nominal compiler build"
	, finish: "Verified four full Python nominal cold builds: "
	, steps: ["Check out the verifier","Check out the immutable candidate","Run actions/setup-python@v6","Verify immutable Python nominal sources and prepare pinned Lean","Capture both full Python nominal cold build pairs",...pythonNominalRoutes.map(r=>"Retain "+r+" Python nominal archives and both captures")]
	, uploads: Object.fromEntries(pythonNominalRoutes.map(r=>[r,["python-nominal-builds-"+r+"-"+product+"-",128]]))
};
/** Authenticate the terminal run, actual source checkout, four ordered cold builds and both upload events. */
export function fetchRepairedPythonNominalOrigin()
{
	return fetchCandidateTrialOrigin(pythonNominalOriginSpec,{run: p.run,job: p.job});
}
/**
 * Record the separately authenticated hosted authority; the acceptance file does not get to choose these identities.
 *
 * @param origin - Authenticated original run, job, ordered logs and uploads.
 */
export function pythonNominalRepairedProvenance(origin)
{
	assert.deepEqual(origin.hosted,{run: p.run,job: p.job,attempt: 1});assert.deepEqual(Object.keys(origin.uploads).sort(),[...pythonNominalRoutes].sort());return {kind: "authenticated-repaired-producer",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([r,a])=>[r,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))};
}

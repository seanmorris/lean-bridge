/** @file Authenticate Python Rack's four original repaired uploads and ordered cold compiler builds. */
import assert from "node:assert/strict";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {pythonRackAbis,pythonRackRoutes} from "./python-rack-original.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPythonRackProducer={verifier: "e3addc827fa9277a8e101311c49dbd2fe9acb4d0",run: 49267159697,job: 151575799147};
export const pythonRackGroups=pythonRackAbis.flatMap(abi=>pythonRackRoutes.map(route=>abi+"-"+route));
export const pythonRackOriginSpec={
	verifier: repairedPythonRackProducer.verifier
	, groups: pythonRackGroups
	, workflow: "repaired-python-rack.yml"
	, tag: "ci/vo1224-repaired-python-rack/"
	, title: "Build both Python Rack wheel pairs twice on both ABIs"
	, start: "clean native Python Rack compiler build"
	, finish: "Verified eight Python Rack builds and both fresh review refusals: "
	, steps: ["Check out the verifier","Check out the immutable candidate","Verify immutable Python Rack sources and prepare pinned Lean","Capture both cold Python Rack builds per author and ABI",...pythonRackGroups.map(g=>"Retain "+g+" Python Rack archives and both captures")]
	, uploads: Object.fromEntries(pythonRackGroups.map(g=>[g,["python-rack-builds-"+g+"-"+product+"-",128]]))
};
/** Authenticate the terminal original first-attempt job, eight ordered cold builds, both ABI setup actions and all uploads. */
export function fetchRepairedPythonRackOrigin()
{
	const p=repairedPythonRackProducer,origin=fetchCandidateTrialOrigin(pythonRackOriginSpec,{run: p.run,job: p.job}),job=JSON.parse(corpusApi("jobs/"+p.job));assert.deepEqual(job.steps.filter(s=>s.name==="Run actions/setup-python@v6").map(s=>[s.status,s.conclusion]),[["completed","success"],["completed","success"]]);return origin;
}
/**
 * Preserve separately authenticated original upload identities and their ordered job log.
 *
 * @param origin - Authenticated terminal producer details.
 */
export function pythonRackRepairedProvenance(origin)
{
	const p=repairedPythonRackProducer;assert.deepEqual(origin.hosted,{run: p.run,job: p.job,attempt: 1});assert.deepEqual(Object.keys(origin.uploads).sort(),[...pythonRackGroups].sort());return {kind: "authenticated-repaired-producer",hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([g,a])=>[g,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))};
}

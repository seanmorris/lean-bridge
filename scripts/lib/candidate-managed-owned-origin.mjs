/** @file Authenticate the selected ecosystem, both clean builds and the five corresponding original uploads. */
import assert from "node:assert/strict";
import {checkCandidateTrialOrigin,fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";

export const managedOwnedVerifier="627aff6b1e0685fd1d442bdfa433eaf71ac919ac";
export const managedOwnedRoutes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
export const managedOwnedCounts={dotnet: {dotnet: 190},jvm: {java: 181,kotlin: 177},php: {"php-native": 180}};
const spec=group=>{
	assert.ok(Object.hasOwn(managedOwnedCounts,group));
	const steps=["Check out the verifier","Check out the immutable candidate","Verify both revisions and install only the selected host's prerequisites","Rebuild and verify ordinary and reviewed packages twice in isolated installations"];
	for(const r of managedOwnedRoutes) steps.push("Retain "+r.replace("-"," ")+" archives");
	steps.push("Retain both complete sets of observations");
	const uploads=Object.fromEntries([...managedOwnedRoutes,"observations"].map(r=>[r,["checked-"+group+"-"+r+"-",r==="observations"?32:96]]));
	return {
		group,steps,uploads,verifier: managedOwnedVerifier
		, workflow: "candidate-managed-owned-checks.yml"
		, tag: "ci/vo1224-checked-"+group+"/"
		, title: "Two clean installs of the selected managed checked-record package"
		, start: "starting four independently installed package trials"
		, finish: "Verified two fresh managed checked-record trials: "
	};
};
/**
 * Check offline hosted records for a single managed target.
 *
 * @param group - Selected target family.
 * @param ids - Expected run and job.
 * @param run - Original workflow run.
 * @param job - Terminal job from the matching attempt.
 * @param artifacts - Original uploaded file identities.
 * @param log - Runner output bytes.
 */
export function checkManagedOwnedOrigin(group,ids,run,job,artifacts,log)
{
	return checkCandidateTrialOrigin(spec(group),ids,run,job,artifacts,log);
}
/**
 * Read the original job and upload events for one managed lane.
 *
 * @param group - Selected target family.
 * @param ids - Expected run and job.
 */
export function fetchManagedOwnedOrigin(group,ids)
{
	return fetchCandidateTrialOrigin(spec(group),ids);
}

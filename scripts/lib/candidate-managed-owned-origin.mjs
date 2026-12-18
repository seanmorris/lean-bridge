/** @file Authenticate the selected ecosystem, both clean builds and the five corresponding original uploads. */
import assert from "node:assert/strict";
import {checkCandidateTrialOrigin,checkTrialBuildOrder,fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";

export const managedOwnedVerifier="627aff6b1e0685fd1d442bdfa433eaf71ac919ac";
export const repairedManagedOwnedVerifier="f25c0c1536e9aeca9154213b004ddb6b5dd9857e";
export const managedOwnedRoutes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
export const managedOwnedCounts={dotnet: {dotnet: 190},jvm: {java: 181,kotlin: 177},php: {"php-native": 180}};
const repairedOrder=(events,group,start,finish)=>{
	const result=checkTrialBuildOrder(events,[group],start,finish);
	const captures=["first","second"].map((pass,i)=>{
		const label=group+"/"+pass, prefix=label+" observed actual cache-off builds ";
		const hits=events.filter(line=>line.startsWith(prefix));assert.equal(hits.length,1,prefix);
		const digest=hits[0].slice(prefix.length);assert.match(digest,/^[0-9a-f]{64}$/u);
		const pos=events.indexOf(hits[0]);
		assert.ok(events.indexOf(label+": "+start)<pos && pos<events.indexOf(label+" verified "+result.series[group][i]));
		return digest;
	});
	assert.notEqual(captures[0],captures[1]);return {...result,captures};
};
const spec=(group,repair)=>{
	assert.ok(Object.hasOwn(managedOwnedCounts,group));
	const steps=["Check out the verifier","Check out the immutable candidate","Verify both revisions and install only the selected host's prerequisites","Rebuild and verify ordinary and reviewed packages twice in isolated installations"];
	for(const r of managedOwnedRoutes) steps.push("Retain "+r.replace("-"," ")+" archives");
	steps.push("Retain both complete sets of observations");
	const uploads=Object.fromEntries([...managedOwnedRoutes,"observations"].map(r=>[r,["checked-"+group+"-"+r+"-",r==="observations"?32:96]]));
	const start="starting four independently installed package trials",finish="Verified two fresh managed checked-record trials: ";
	return {
		group
		, steps
		, uploads
		, verifier: repair?repairedManagedOwnedVerifier:managedOwnedVerifier
		, workflow: "candidate-managed-owned-checks.yml"
		, tag: (repair?"ci/vo1224-repaired-checked-":"ci/vo1224-checked-")+group+"/"
		, title: "Two clean installs of the selected managed checked-record package"
		, start,finish
		, ...repair?{checkOrder: events=>repairedOrder(events,group,start,finish)}:{}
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
 * @param repair - Require the repaired producer's independent cache-off capture events.
 */
export function checkManagedOwnedOrigin(group,ids,run,job,artifacts,log,repair=false)
{
	return checkCandidateTrialOrigin(spec(group,repair),ids,run,job,artifacts,log);
}
/**
 * Read the original job and upload events for one managed lane.
 *
 * @param group - Selected target family.
 * @param ids - Expected run and job.
 * @param repair - Select the repaired verifier's tag and build transcript.
 */
export function fetchManagedOwnedOrigin(group,ids,repair=false)
{
	return fetchCandidateTrialOrigin(spec(group,repair),ids);
}

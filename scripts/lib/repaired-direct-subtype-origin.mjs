/** @file Verify the original workflow and all four build events before trusting either upload. */
import assert from "node:assert/strict";
import {checkTrialBuildOrder,fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedSubtypeVerifier="cb9785c55ea4fd7e8b2dbe21664481615521cf04";
export const subtypeCheckStep="Match repaired archives and installed calls to the original Subtype releases";
export const subtypeCheckMarker="Repaired direct Subtype cold builds and published package contents ";
/**
 * Describe the required hosted steps for direct Subtype builds.
 *
 * @param product - Immutable product revision under test.
 * @param old - Original package record for the same author routes.
 */
export function directSubtypeOriginSpec(product,old)
{
	const repair=product===workshopPackageProduct;assert.ok(repair||product===corpusCandidate);
	const groups=["ordinary-source","reviewed-ir"],verifier=repair?repairedSubtypeVerifier:old.producer;
	const start="clean four native package APIs build and installed direct Subtype callers",finish="Verified four native package APIs direct Subtype routes: ";
	return {
		verifier
		, groups
		, start
		, finish
		, workflow: "candidate-direct-subtype.yml"
		, tag: "ci/vo1224-"+(repair?"repaired-":"")+"direct-subtype/"
		, title: "Install and relocate direct Subtype NuGet, RubyGems, Cargo and Composer packages"
		, steps: [
			"Check out verifier and independent callers"
			, "Check out the immutable producer without historical evidence"
			, "Verify inputs before installing downstream tools"
			, "Install isolated SDK and record tool paths"
			, "Run both clean producers and their source-free consumers"
			, "Retain ordinary-source packages and observations"
			, "Retain reviewed-IR packages and observations"
			, ...repair?[subtypeCheckStep]:[]]
		, uploads: Object.fromEntries(groups.map(r=>[r,["direct-subtype-"+r+"-"+product+"-",320]]))
		, /**
		 * Verify the build sequence and the timing of the repair digest.
		 *
		 * @param events - Workflow log markers in execution order.
		 */
		checkOrder(events){
			const result=checkTrialBuildOrder(events,groups,start,finish);
			if(repair)
			{
				const matches=events.filter(e=>e.startsWith(subtypeCheckMarker));assert.equal(matches.length,1);
				const h=matches[0].slice(subtypeCheckMarker.length);assert.match(h,/^[a-f0-9]{64}$/u);
				assert.ok(events.indexOf(matches[0])>events.indexOf(finish+result.comparison));result.captures=h;
			}
			return result;
		}
	};
}
/**
 * Verify the original Subtype inputs against the hosted run and job.
 *
 * @param product - Immutable product revision under test.
 * @param old - Original package record for the same author routes.
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 */
export function directSubtypeOriginals(product,old,run,job)
{
	const repair=product===workshopPackageProduct;
	const orig=fetchCandidateTrialOrigin(directSubtypeOriginSpec(product,old),repair?{run,job}:{run: old.hosted.run,job: old.hosted.job});
	if(!repair)assert.deepEqual([orig.hosted,orig.log,orig.comparison],[old.hosted,old.log,old.comparison]);
	for(const [route,a] of Object.entries(orig.uploads))
	{
		assert.equal(a.workflow_run.head_branch,"ci/vo1224-"+(repair?"repaired-":"")+"direct-subtype/"+(repair?repairedSubtypeVerifier:old.producer));
		assert.equal(a.workflow_run.repository_id,a.workflow_run.head_repository_id);
		const h=old.records[route];assert.deepEqual(orig.builds[route],h.group.trials.map(v=>v.semantic));
		if(!repair)assert.deepEqual([a.id,a.size_in_bytes,a.digest],[h.upload.id,h.upload.bytes,h.upload.digest]);
	}
	return orig;
}

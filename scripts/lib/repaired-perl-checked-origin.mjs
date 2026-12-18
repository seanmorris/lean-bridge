/** @file Bind the eight Perl checked compiler invocations and four original uploads to the exact successful hosted job. */
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {perlCheckedKinds,perlCheckedRoutes} from "./perl-checked-original.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPerlCheckedProducer={verifier: "f024e8ee8d78030f9654790e300ab86ef5fa1457",run: 49277390264,job: 151611004054};
export const repairedPerlCheckedOriginSpec={
	verifier: repairedPerlCheckedProducer.verifier
	, workflow: "repaired-perl-checked.yml"
	, tag: "ci/vo1224-repaired-perl-checked/"
	, title: "Build both Perl checked callback suites twice"
	, steps: ["Verify immutable Perl checked sources and prepare pinned Lean","Verify or build four version and threading combinations","Capture both clean Perl checked build pairs on all ABIs",...perlCheckedKinds.flatMap(k=>perlCheckedRoutes.map(r=>"Retain "+k+" "+r+" Perl packages and both captures"))]
	, groups: perlCheckedKinds.flatMap(k=>perlCheckedRoutes.map(r=>k+"-"+r))
	, start: "clean native Perl checked compiler build"
	, finish: "Verified eight Perl checked cold builds on four ABIs: "
	, uploads: Object.fromEntries(perlCheckedKinds.flatMap(k=>perlCheckedRoutes.map(r=>[k+"-"+r,["perl-checked-builds-"+k+"-"+r+"-"+product+"-",256]])))
};
/** Read the actual terminal first-attempt run, job, ordered log and four upload events. */
export const fetchRepairedPerlCheckedOrigin=()=>fetchCandidateTrialOrigin(repairedPerlCheckedOriginSpec,repairedPerlCheckedProducer);
/**
 * Preserve the immutable archive identities and the log-bound result comparison.
 *
 * @param origin - Independently authenticated original GitHub records.
 */
export const perlCheckedRepairedProvenance=origin=>({hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([k,a])=>[k,{id: a.id,bytes: a.size_in_bytes,zip: a.digest}]))});

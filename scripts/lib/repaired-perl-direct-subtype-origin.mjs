/** @file Authenticate the exact four full direct-Subtype cold builds, terminal hosted attempt and both original uploads. */
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {perlDirectSubtypeRoutes as routes} from "./repaired-perl-direct-subtype.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPerlDirectSubtypeProducer={verifier: "05a1047bbab0c43f52e9f1592379f9c6a321d5a9",run: 49288281581,job: 151648691811};
export const repairedPerlDirectSubtypeSpec={
	verifier: repairedPerlDirectSubtypeProducer.verifier
	, workflow: "repaired-perl-direct-subtype.yml"
	, tag: "ci/vo1224-repaired-perl-direct-subtype/"
	, title: "Build full direct Subtype CPAN authors twice"
	, steps: ["Verify immutable direct Subtype sources and prepare pinned Lean","Verify or build four version and threading combinations","Capture both full direct Subtype build pairs on all ABIs","Retain ordinary source CPAN packages and both captures","Retain reviewed IR CPAN packages and both captures"]
	, groups: routes
	, start: "clean native Perl direct Subtype compiler build"
	, finish: "Verified four Perl direct Subtype cold builds on four ABIs: "
	, uploads: Object.fromEntries(routes.map(route=>[route,["perl-direct-subtype-builds-"+route+"-"+product+"-",256]]))
};
/** Only a successful terminal first attempt with all ordered build/upload events can supply installed evidence. */
export const fetchRepairedPerlDirectSubtypeOrigin=()=>fetchCandidateTrialOrigin(repairedPerlDirectSubtypeSpec,repairedPerlDirectSubtypeProducer);
/**
 * Preserve immutable upload identities and the original runner comparison, not a neighboring job's green status.
 *
 * @param origin - Independently authenticated actual run/job/log/upload records.
 */
export const perlDirectSubtypeRepairedProvenance=origin=>({hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([r,a])=>[r,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))});

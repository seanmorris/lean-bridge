/** @file Authenticate the terminal repaired three-author Perl host-field builds and their original upload events. */
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {pairRoutes as routes} from "./candidate-perl-pair-replay.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPerlPairProducer={verifier: "54f565f6b8ced86e3ecba64fde04953db95b6c25",run: 49303661098,job: 151702276505};
export const repairedPerlPairSpec={
	verifier: repairedPerlPairProducer.verifier
	, workflow: "repaired-perl-pair.yml",tag: "ci/vo1224-repaired-perl-pair/"
	, title: "Build Gauge and Inspector CPAN authors twice"
	, steps: ["Verify immutable host-field sources and prepare pinned Lean"
		, "Verify or build four version and threading combinations"
		, "Capture all six host-field builds and reject reordered review"
		, "Retain ordinary source CPAN packages and both captures"
		, "Retain reviewed IR CPAN packages and both captures"
		, "Retain Inspector peer CPAN packages and both captures"]
	, groups: routes,start: "clean native Perl host-field compiler build"
	, finish: "Verified six Perl host-field cold builds and reordered review refusal: "
	, uploads: Object.fromEntries(routes.map(route=>[route,["perl-pair-builds-"+route+"-"+product+"-",256]]))
};
/** Only a successful terminal first attempt with all ordered builds and original uploads may supply evidence. */
export const fetchRepairedPerlPairOrigin=()=>fetchCandidateTrialOrigin(repairedPerlPairSpec,repairedPerlPairProducer);
/**
 * Preserve actual hosted/log/comparison/upload identities before accepting any retained metadata.
 *
 * @param origin - Authenticated original runner metadata and complete chronological log.
 */
export const perlPairRepairedProvenance=origin=>({hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([route,a])=>[route,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))});

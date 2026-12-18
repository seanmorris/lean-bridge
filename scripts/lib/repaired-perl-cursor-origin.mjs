/** @file Authenticate the terminal repaired full synchronous Perl iterator build pairs and original upload events. */
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {dialsRoutes as routes} from "./candidate-dials.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPerlCursorProducer={verifier: "ebf53ed0557ce427b5babcef42df2c1d9f1392ce",run: 49406942346,job: 152071531549};
export const repairedPerlCursorSpec={
	verifier: repairedPerlCursorProducer.verifier
	, workflow: "repaired-perl-cursor.yml",tag: "ci/vo1224-repaired-perl-cursor/"
	, title: "Build complete leased-iterator CPAN authors twice"
	, steps: ["Verify immutable leased-iterator sources and prepare pinned Lean"
		, "Verify or build four version and threading combinations"
		, "Capture both complete iterator build pairs on all ABIs"
		, "Retain ordinary source CPAN packages and both captures"
		, "Retain reviewed IR CPAN packages and both captures"]
	, groups: routes,start: "clean native Perl iterator compiler build"
	, finish: "Verified four complete Perl iterator cold builds on four ABIs: "
	, uploads: Object.fromEntries(routes.map(route=>[route,["perl-cursor-builds-"+route+"-"+product+"-",256]]))
};
/** Only a successful terminal first attempt with all ordered cold builds and original uploads supplies evidence. */
export const fetchRepairedPerlCursorOrigin=()=>fetchCandidateTrialOrigin(repairedPerlCursorSpec,repairedPerlCursorProducer);
/**
 * Retain actual hosted/log/comparison/upload identities before accepting any captured metadata.
 *
 * @param origin - Authenticated original runner metadata and ordered complete log.
 */
export const perlCursorRepairedProvenance=origin=>({hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([route,a])=>[route,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))});

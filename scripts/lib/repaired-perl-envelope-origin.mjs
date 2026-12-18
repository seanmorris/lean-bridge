/** @file Authenticate the exact four full recursive-Envelope cold builds, terminal hosted attempt and both original uploads. */
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {perlEnvelopeRoutes as routes} from "./repaired-perl-envelope.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
export const repairedPerlEnvelopeProducer={verifier: "11f928f142bba8a694bd6cce8ae1de0ece5bf956",run: 49295379444,job: 151673249825};
export const repairedPerlEnvelopeSpec={
	verifier: repairedPerlEnvelopeProducer.verifier
	, workflow: "repaired-perl-envelope.yml"
	, tag: "ci/vo1224-repaired-perl-envelope/"
	, title: "Build full recursive Envelope CPAN authors twice"
	, steps: ["Verify immutable recursive Envelope sources and prepare pinned Lean","Verify or build four version and threading combinations","Capture both full recursive Envelope build pairs on all ABIs","Retain ordinary source CPAN packages and both captures","Retain reviewed IR CPAN packages and both captures"]
	, groups: routes
	, start: "clean native Perl recursive Envelope compiler build"
	, finish: "Verified four Perl recursive Envelope cold builds on four ABIs: "
	, uploads: Object.fromEntries(routes.map(route=>[route,["perl-envelope-builds-"+route+"-"+product+"-",256]]))
};
/** Only a successful terminal first attempt with all ordered build/upload events can supply installed evidence. */
export const fetchRepairedPerlEnvelopeOrigin=()=>fetchCandidateTrialOrigin(repairedPerlEnvelopeSpec,repairedPerlEnvelopeProducer);
/**
 * Preserve immutable upload identities and the original runner comparison, not a neighboring job's green status.
 *
 * @param origin - Independently authenticated actual run/job/log/upload records.
 */
export const perlEnvelopeRepairedProvenance=origin=>({hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([r,a])=>[r,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))});

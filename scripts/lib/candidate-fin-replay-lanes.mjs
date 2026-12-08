/** @file Immutable, disjoint inputs for the Lean-produced result and application-produced optional result. */
import assert from "node:assert/strict";
import {callbackFinConfiguration,callbackFinFixture,callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {finLanguages,finLanguageTrees,finBoundaryOutput,languageFinContract} from "./candidate-language-fin.mjs";
import {optionRepliesConfig,optionRepliesFixture,optionRepliesReview,optionReplyContract,optionReplyTrees} from "./candidate-fin-option-replies.mjs";

export const finOrigin={verifier: "470247d9ec2d89c4466c15c258ad5f78dcdb1cc6",run: 48127071511,job: 147692853487};
export const optionFinOrigin={verifier: "8bb1bc4b839f8f4adbec1867476a6e77d8d06344",run: 48131166510,job: 147707398285};
const lanes={
	"language-fin": {
		...finOrigin
		, packageName: "reviewedcallbacks"
		, leanFile: "ReviewedCallbacks.lean"
		, fixture: callbackFinFixture
		, trees: finLanguageTrees
		, review: callbackFinReviewedIr
		, contract: languageFinContract
		, configure: callbackFinConfiguration
		, sourceSet: "e9506961624599d6335549d4fdf0db88014059ba89a26255fccac2637e24297c"
		, reviewSha: "4dba9813f6b740b40b95f1c7bfb2dd2ed46d8db64eba4d200011424dd70c4c67"
		, source: (h,ext)=>"tests/fixtures/callback-fin-consumers/"+h+"."+ext
		, bounds: ext=>"tests/fixtures/candidate-fin-consumers/bounds."+ext
		, expected: host=>["callback-fin-language-ok:"+finLanguages[host].checks+"\n",finBoundaryOutput]
	}
	, "option-fin": {
		...optionFinOrigin
		, packageName: "finreplies"
		, leanFile: "FinReplies.lean"
		, fixture: optionRepliesFixture
		, trees: optionReplyTrees
		, review: optionRepliesReview
		, contract: optionReplyContract
		, configure: optionRepliesConfig
		, sourceSet: "84492368c02af37ce1adcf4e03e3c4a48e16094dae617eb4ad8df6a04f4a257b"
		, reviewSha: "db5e9da23772219de1d4a5145baeed1dfd1a589a998452bcbdb9074637532be9"
		, source: (_h,ext)=>"tests/fixtures/candidate-option-fin-consumers/valid."+ext
		, bounds: ext=>"tests/fixtures/candidate-option-fin-consumers/bounds."+ext
		, expected: ()=>["option-fin-valid:8\n","option-fin-bounds:6-refused:6-recovered:continuation-suppressed\n"]
	}
};
/**
 * Select by explicit suite, never by fields inside the report under verification.
 *
 * @param suite - Independently supplied, known verification lane.
 */
export function finReplayLane(suite)
{
	assert.ok(Object.hasOwn(lanes,suite),"Unknown Fin verification lane");return lanes[suite];
}

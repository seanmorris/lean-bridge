/** @file Select only the two reviewed callback suites of the pinned portable producer. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackCheckedRecordConfiguration} from "../../tests/helpers/callback-checked-record-fixture.mjs";
import {callbackSubtypeConfiguration} from "../../tests/helpers/callback-subtype-fixture.mjs";
import {checkedCallbackCases} from "./candidate-npm-checked-positions.mjs";
import {portableChecked,portableCheckedClient,portableCheckedContract} from "./candidate-portable-checked.mjs";

export const portableCheckedOrigin={verifier: "647c992897667151321fc94dd196510a962d9682",run: 48173538286,job: 147857439851};
export const repairedPortableOrigin={verifier: "f5f5f153ec27188dfac6f1d02554b9b86cd97693",run: 48959911141,job: 150586474639};
/**
 * Require the separately restored author file even when the other route succeeded.
 *
 * @param suite - Accepted original checked family.
 * @param review - Original author's canonical JSON document.
 */
export function checkedReplayLane(suite,review)
{
	assert.ok(Object.hasOwn(portableChecked,suite));const s=portableChecked[suite],record=suite==="callback-checked-record",module=checkedCallbackCases[suite].module;
	assert.equal(sha256(canonicalJson(review)),s.review);portableCheckedContract(suite,review);
	return {
		...portableCheckedOrigin
		, checked: true
		, packageName: s.name
		, leanFile: module+".lean"
		, fixture: "tests/fixtures/onboarding/"+s.name
		, trees: s.trees
		, reviewSha: s.review
		, review: ()=>review
		, contract: ir=>portableCheckedContract(suite,ir)
		, configure: record?callbackCheckedRecordConfiguration:callbackSubtypeConfiguration
		, pythonModule: "lean_"+module.toLowerCase()
		, sourceSet: record?"4459c127d0e9e08e25384579d6581d5107c1bca09b46740f3b064c140db1971d":"50054999aa4002ea2ca107ad87b94990900759d21ba156d819eb211a303000a6"
		, source: (h,ext)=>"tests/fixtures/"+suite+"-consumers/"+h+"."+ext
		, bounds: ext=>"scripts/fixtures/candidate-checked-callbacks/"+s.file+"."+ext
		, expected: host=>{const p=portableCheckedClient(suite,host);return [p.success+":"+p.checks+"\n",p.boundary];}
	};
}

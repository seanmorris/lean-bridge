/** @file Identify the earlier CPAN authors and application sources, independently of new package hashes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
const inputs={
	"perl-callables": ["7143652fd0ff674d36e4245d481532be7dea551a4955f1e69edb80f842f0ecbe","1231452ddc6e770c9a2425999d19d005e614e72aab82ca015434ad25a9d51baf","d2edf3249c8da2085be68fd28557f74073e0e30511c006f425b7ded4a4eeb63c","e777a4036950a9f3394f0b1743e0d27b8d84aded6937566e39a8fc90168bc0a6"]
	, "perl-collections": ["d1545f7d2d3e36cb9daeef3376a018790f8c067a696670c89422fc1b0d3615c5","8e413d1dbb177e7785b0da020c7890ed9393e80af91307cef63dff2aa6cb5e89","f6bfa12c9106cb69a1bc676239dbc8bb1c59a7fa0bd734b2a3f1a4500439bd85","585ebfc6db6a6af1fbfdd9a60df14cdec04e276d4c72af28fa77b41ce4f55dae"]
	, "perl-structured-callables": ["923d8b10907e4d07e59f63a4dd0f1d36f4051ac46ef89bede5ee5d968242e791","74dcbf42b03b7e87d817ea771f624d4f97f0f09a0b3c1c902bf62e61f1bf8c00","c9a6a20e4502283045d8cdc8256309aecff1f040a6f5166f8b52482614a9a2ef","ae229a56134dbbf65db689f35e42ffd56dd863819e503013687bb417f55a10cc"]
};
/**
 * Check both routes and pin the unchanged acceptance and the actual concatenated Perl caller.
 *
 * @param suite - Which of the primitive callbacks, structured callbacks or collections was built.
 * @param test - Digest of the acceptance test.
 * @param caller - Digest of the original installed application.
 * @param trees - Ordinary and reviewed author tree digests, respectively.
 */
export function repairedCpanInputs(suite,test,caller,trees)
{
	assert.ok(Object.hasOwn(inputs,suite));assert.deepEqual([test,caller,...trees],inputs[suite]);return sha256(canonicalJson({suite,test,caller,trees}));
}

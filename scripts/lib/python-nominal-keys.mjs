/** @file Qualify only the two full Python nominal input positions after actual compiler and both-floor installed acceptance. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPythonNominalRepair} from "./python-nominal-repair.mjs";
export const pythonNominalHosted={
	kind: "authenticated-repaired-producer"
	, hosted: {run: 49271309068,job: 151589993392,attempt: 1}
	, log: "b22eaa914811a3d3a522349290d85622541b48f586afb1b454f7830187cdda48"
	, comparison: "a1f7d4f8296ba8f27c37cd539efe8cc316db5029c31a6125d2cc31cb3b5562ce"
	, uploads: {
		ordinary: {id: 16742963624,bytes: 55400193,digest: "sha256:6c30435e5bf7a0a2ecd8f494b82e08bdcdef2d3926093223438c12df8c6d032d"}
		, reviewed: {id: 16742963639,bytes: 56187144,digest: "sha256:7ca3c739ad0560bcfa7beca7db52304421c0388ab81237baec3bedc443866108"}
	}
};
/**
 * The nineteen primitives, nested sites, ABIs, repeated builds and placements do not multiply the two matrix cases.
 *
 * @param control - Independent original stock acceptance.
 * @param r - Complete repaired producer and stock acceptance.
 * @param occupied - Positions already credited to other evidence.
 */
export function pythonNominalCases(control,r,occupied)
{
	checkPythonNominalRepair(control,r,pythonNominalHosted);const cases=["python/subtype/ordinary-source/parameter","python/subtype/reviewed-ir/parameter"];for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
/**
 * Only the completed canonical original/repaired receipts and fixed original hosted identity can enter the ledger.
 *
 * @param control - Actual original stock bytes.
 * @param raw - Actual independently collected repaired stock bytes.
 * @param occupied - Already credited matrix positions.
 */
export function installedPythonNominalCases(control,raw,occupied)
{
	assert.equal(sha256(control),"b7a3d75c32d3c62cc5c95bd4ab7614a07dcc83b20a65c1403ca1b68b1c92e434");assert.equal(sha256(raw),"3ffce2f288faa13599064c3b4b9e635eb58c4a6488c0f9feee90872eda7ea8e2");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return pythonNominalCases(c,r,occupied);
}

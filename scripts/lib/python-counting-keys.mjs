/** @file Counting signatures require both ABI floors, independent authors, cold builds and complete installed cursor behavior. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPythonCountingRepair} from "./python-counting-repair.mjs";
export const pythonCountingHosted={
	kind: "authenticated-repaired-producer"
	, hosted: {run: 49260629031,job: 151553405409,attempt: 1}
	, log: "51f9d3981a89ba418f504bc971d8ce7cd4dab400ae8c4b55b8d712f0cafccc68"
	, comparison: "2dacf1de84e69ae3782db08131243f581f852acf6e2fdd888a67b03819858300"
	, uploads: {
		"311-ordinary": {id: 16738760330,bytes: 51432686,digest: "sha256:e8f1ae7a24e58d46ae8d1afd0c9b2028dfbc83073310a07b6530aaa5adea7611"}
		, "311-reviewed": {id: 16738610528,bytes: 51447991,digest: "sha256:f849440b303782fef1f8a49c3386024be63ab313a14527359cb4eff3bf251b97"}
		, "312-ordinary": {id: 16738071425,bytes: 51432947,digest: "sha256:60e1a976bb3cd9c4845adeb54d5e2ed09ec43cceaac1f15da398d3bd21d50037"}
		, "312-reviewed": {id: 16738540609,bytes: 51448248,digest: "sha256:bea756794f81d0036f3e88b9e275acd28232b7c83a75ea7915600bdf36c711b4"}
	}
};
/**
 * The three protocols, two ABIs, repeated cold builds, callers and placements are required evidence, not extra cases.
 *
 * @param control - Independently executed original stock acceptance.
 * @param receipt - Complete repaired compiler and installed acceptance.
 * @param occupied - Already credited matrix positions.
 */
export function pythonCountingCases(control,receipt,occupied)
{
	checkPythonCountingRepair(control,receipt,pythonCountingHosted);const cases=["python/iterator/ordinary-source/signature","python/iterator/reviewed-ir/signature"];for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
/**
 * Only the completed canonical original control and independently executed repaired acceptance may enter the ledger.
 *
 * @param control - Actual original stock control bytes.
 * @param raw - Actual repaired stock acceptance bytes.
 * @param occupied - Already credited matrix positions.
 */
export function installedPythonCountingCases(control,raw,occupied)
{
	assert.equal(sha256(control),"ee90d4b3610b30f63592498a74adea1ea7701255668bcc6c7428748dad91d76e");assert.equal(sha256(raw),"e0c9d5c558c1e00ad5ba5e8c837d3de029fd1729a745d28e46268b549134f17d");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return pythonCountingCases(c,r,occupied);
}

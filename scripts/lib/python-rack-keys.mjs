/** @file Python Rack fields require both ABI floors, eight cold builds, two fresh semantic refusals and complete installed lifetimes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPythonRackRepair} from "./python-rack-repair.mjs";
export const pythonRackHosted={
	kind: "authenticated-repaired-producer"
	, hosted: {run: 49267159697,job: 151575799147,attempt: 1}
	, log: "bfa3fbd7cd7e9d42f645ab3068e3d2776c832e6301ac0718972e4f1e127735a3"
	, comparison: "a903159796c56f8eca07591d6013eb38578867b3170021556a33fb1bbe540f87"
	, uploads: {
		"311-ordinary": {id: 16741101824,bytes: 51438237,digest: "sha256:01468344e28a7d04576c8df9944e551c50fdcb3b46baf5fa572fd3d11c9b5b27"}
		, "311-reviewed": {id: 16741512270,bytes: 51439711,digest: "sha256:336fe9aefe102c0cd8172d744f5233c9f33d82205043a0c1d43401b8d6c3e288"}
		, "312-ordinary": {id: 16740762540,bytes: 51438649,digest: "sha256:9c6724388d44735f7d2e1ea41e0dd095323f38a2c35048084dbd6a0966c7cd5d"}
		, "312-reviewed": {id: 16741621912,bytes: 51440113,digest: "sha256:772def60c3d500673a5b02d9628b6aeedcfafa9d70fcbe70f8b354c2ec2cf57c"}
	}
};
/**
 * The two Box fields, ABIs, repeated builds, rejected reviews and relocated callers are requirements, not extra cases.
 *
 * @param control - Independently executed original stock acceptance.
 * @param receipt - Complete repaired compiler and installed acceptance.
 * @param occupied - Already credited matrix positions.
 */
export function pythonRackCases(control,receipt,occupied)
{
	checkPythonRackRepair(control,receipt,pythonRackHosted);const cases=["python/host-object/ordinary-source/field","python/host-object/reviewed-ir/field"];for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
/**
 * Admit only the canonical completed original controls and independently executed repaired acceptance.
 *
 * @param control - Actual original stock control bytes.
 * @param raw - Actual repaired stock acceptance bytes.
 * @param occupied - Already credited matrix positions.
 */
export function installedPythonRackCases(control,raw,occupied)
{
	assert.equal(sha256(control),"082281df43e770ada4c88f7d1aef8100e85048a6fbf0845cff9f2b6ca9b9b1f9");assert.equal(sha256(raw),"9e3e747400dc9857e99988a26ddaa8f1b76eb2cb296aceade0057871eef4f175");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return pythonRackCases(c,r,occupied);
}

/** @file Pin the single test-only import that selects the shipped Linux ABI in the isolated PHP fault probe. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

export const phpRecursiveNativeProbe="php-recursive-callable-native.mjs";
const before="import { brokerHeader } from '../../src/backends/native/runtime-broker.mjs';";
const after=before.replace("{ brokerHeader }","{ linuxBrokerHeader as brokerHeader }");
export const phpProbeHeaderWitness=Object.freeze({
	original: "4f90bd0befcd222f2b102193cb43fcf799a88ffe20004a524b24589f32160c1c"
	, staged: "30ba3f072c5bdcba2cebebfadacb843fa19bedecfa18f2eed20a41b4382693f6"
	, portable: {bytes: 2331,sha256: "8e2b345b6ba174e8c2e7273df267bfa15fd8f7a2a828a1e0aae704cb3511718b"}
	, linux: {bytes: 2627,sha256: "848a540c16dbd6e2572be521cfbc027177f7f6c62635a0fa41217ca83a98f376"}
});

/**
 * Change only the scratch copy. Reject any original or staged source drift.
 *
 * @param bytes - Original archive or receipt bytes.
 */
export function stagePhpRecursiveProbe(bytes)
{
	assert.equal(sha256(bytes),phpProbeHeaderWitness.original);
	const body=bytes.toString("utf8");assert.equal(body.split(before).length,2);
	const staged=Buffer.from(body.replace(before,after));assert.equal(sha256(staged),phpProbeHeaderWitness.staged);
	return staged;
}

/** @file Identify proof-result rows with no runtime API, separately from installed host observations. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {closeDirectProofErasureMatrix} from "../../tests/helpers/direct-proof-erasure-matrix.mjs";
import {candidateProofId,proofControlTap} from "./candidate-proof-jobs.mjs";

export const proofAuditPath="docs/evidence/proof-erasure-retained-audit-20261028.json";

/**
 * Read the compiler control shared by the proof package lanes.
 *
 * @param candidate - Immutable release revision.
 * @param bytes - Original compact compiler receipt.
 */
export function readProofControl(candidate,bytes)
{
	assert.equal(sha256(bytes),"b6317f6e59b1e1ac7ace96b74c526c95c631337805b83e858887992cd6a04868");
	const c=JSON.parse(bytes);assert.deepEqual([c.candidate,c.scope,c.hosted.run],[candidate,"compiler-control-no-host-cells",candidateProofId]);
	return c;
}

/**
 * Map the exact inventory positions governed by the one compiler control. The
 * returned references are annotations, never candidate package receipts.
 *
 * @param candidate - Immutable release revision.
 * @param audit - Original disposition audit from that revision.
 * @param bytes - Original compact compiler receipt.
 * @param tap - Its retained terminal TAP.
 */
export function candidateProofRefusals(candidate,audit,bytes,tap)
{
	const c=readProofControl(candidate,bytes);
	assert.equal(sha256(tap),c.tapSha256);
	assert.equal(proofControlTap(Buffer.from(c.compiler+"\n"+tap)).tap,tap.toString());
	assert.equal(sha256(audit),"cbe87eac915a5db2f545e206c67badcc030020f7b8b819c680d81d60a4ff46e1");
	const {dispositions}=closeDirectProofErasureMatrix(JSON.parse(audit)),out=new Map();
	for(const {cell,disposition,reason,control} of dispositions) if(disposition==="explicit-refusal")
	{
		assert.deepEqual([control.path,control.name,control.diagnostic],[c.testFile,c.test,"proof-only"]);
		out.set(cell,{reason,evidence: "proof-refusal-control",run: c.hosted.run,job: c.hosted.job});
	}
	assert.equal(out.size,34);return out;
}

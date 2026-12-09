/** Inspect the independently reinstalled Gauge receipt, never granting credit for the producer alone. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {rustPairReceiptKeys} from "./lib/candidate-rust-pair-receipt.mjs";
import {rustPairAuthority,rustPairReplaySpec,rustPairVerificationJob} from "./lib/candidate-rust-pair-verification.mjs";
assert.deepEqual(process.argv.slice(2),["--inspect"]);
const origin=fetchCandidateTrialOrigin(rustPairReplaySpec,rustPairVerificationJob),a=origin.uploads.receipt;
const result=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await readdir(root),["rust-pair.json"]);const raw=await readFile(join(root,"rust-pair.json")),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),origin.comparison);
	const keys=rustPairReceiptKeys(r,rustPairAuthority);return {...rustPairVerificationJob,artifact:a.id,bytes:a.size_in_bytes,zip:a.digest,log:origin.log,receipt:sha256(raw),keys};
});
console.log(JSON.stringify(result));

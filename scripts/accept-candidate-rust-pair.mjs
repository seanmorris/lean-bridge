/** @file Inspect the independently reinstalled Gauge receipt, never granting credit for the producer alone. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {rustPairReceiptKeys} from "./lib/candidate-rust-pair-receipt.mjs";
import {rustPairAuthority,rustPairReceiptHash,rustPairReplaySpec,rustPairVerification,rustPairVerificationJob} from "./lib/candidate-rust-pair-verification.mjs";
const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const origin=fetchCandidateTrialOrigin(rustPairReplaySpec,rustPairVerificationJob),a=origin.uploads.receipt;
assert.deepEqual({...rustPairVerificationJob,artifact: a.id,bytes: a.size_in_bytes,zip: a.digest,log: origin.log},rustPairVerification);
assert.equal(origin.comparison,rustPairReceiptHash);
const result=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await readdir(root),["rust-pair.json"]);const raw=await readFile(join(root,"rust-pair.json")),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),origin.comparison);
	const keys=rustPairReceiptKeys(r,rustPairAuthority);
	if(dest!=="--inspect")await writeFile(dest,raw,{flag: "wx"});
	return {...rustPairVerification,receipt: sha256(raw),keys};
});
console.log(JSON.stringify(result));

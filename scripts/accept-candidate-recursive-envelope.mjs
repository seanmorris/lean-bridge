/** @file Authenticate the independent verification job and its upload before accepting a receipt. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {envelopeReceiptKeys,envelopeReceiptHash,envelopeVerification as v} from "./lib/candidate-envelope-receipts.mjs";
const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const spec={
	verifier: "51648ae4887e4ad46bbdca16bf8944a89afa30de"
	, tag: "ci/vo1224-recursive-envelope-replay/"
	, workflow: "candidate-recursive-envelope-replay.yml"
	, title: "Reopen both recursive handoffs and rerun the public Envelope.tree callers"
	, steps: ["Install downstream tools and verify the immutable inputs","Authenticate each upload and run all public clients on a fresh runner","Retain the verified package and installation receipt"]
	, groups: ["receipt"],uploads: {receipt: ["recursive-envelope-verified-",4]}
	, /**
	 * Check the producer log sequence and the terminal receipt digest.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const rows=["ordinary-source","reviewed-ir"].map(r=>r+": authenticated both original NuGet/Composer handoffs and repeated the recursive field checks");
		const end="Verified recursive Envelope.tree receipt ";rows.push(end+envelopeReceiptHash);
		assert.deepEqual(events.filter(e=>rows.includes(e)||e.startsWith(end)),rows);return {series: {},comparison: envelopeReceiptHash};
	}
};
const origin=fetchCandidateTrialOrigin(spec,{run: v.run,job: v.job}),a=origin.uploads.receipt;
assert.deepEqual([a.id,a.size_in_bytes,a.digest,origin.log],[v.artifact,v.bytes,v.zip,v.log]);
const raw=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await readdir(root),["receipt.json"]);const bytes=await readFile(join(root,"receipt.json")),r=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),origin.comparison);console.log(JSON.stringify(envelopeReceiptKeys(r)));return bytes;
});
await writeFile(dest,raw,{flag: "wx"});console.log("Accepted "+origin.comparison);

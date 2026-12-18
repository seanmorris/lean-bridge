/** @file Admit a single successful independent replay and verify its evidence before creating a local receipt. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {perlPacketReceiptKeys,packetReceiptHash,packetVerification as verified} from "./lib/candidate-perl-packet-receipt.mjs";
const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const spec={
	verifier: "76892e19adde38efb3648bbd0b743d9dbb683470"
	, tag: "ci/vo1224-perl-packet-fields-replay/"
	, workflow: "candidate-perl-packet-fields-replay.yml"
	, title: "Reopen both CPAN packet handoffs and reinstall on four Perl ABIs"
	, steps: ["Verify immutable inputs without installing Lean","Verify or build four version and threading combinations","Reopen component and runtime archives and reinstall both ways","Retain the verified CPAN receipt"]
	, groups: ["receipt"],uploads: {receipt: ["perl-packet-fields-verified-",4]}
	, /**
	 * Check the producer log sequence and the terminal receipt digest.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const end="Verified independent CPAN packet fields receipt ",complete=events.filter(e=>e.startsWith(end));
		assert.equal(complete.length,1);const comparison=complete[0].slice(end.length);assert.match(comparison,/^[a-f0-9]{64}$/u);
		const ordered=["compounds","aliases","variants"].flatMap(s=>["ordinary-source","reviewed-ir"].map(route=>s+"/"+route+": authenticated both CPAN handoffs and reran all eight installed callers"));
		ordered.push(complete[0]);assert.deepEqual(events.filter(e=>ordered.includes(e)),ordered);return {series: {},comparison};
	}
};
const ids={run: verified.run,job: verified.job},origin=fetchCandidateTrialOrigin(spec,ids),a=origin.uploads.receipt;
assert.deepEqual([a.id,a.size_in_bytes,a.digest,origin.log,origin.comparison],[verified.artifact,verified.bytes,verified.zip,verified.log,packetReceiptHash]);
const bytes=await withBoundedCandidateArchive(a,null,16,async root=>{
	assert.deepEqual(await readdir(root),["receipt.json"]);const raw=await readFile(join(root,"receipt.json")),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),origin.comparison);
	console.log(JSON.stringify(perlPacketReceiptKeys(r)));return raw;
});
await writeFile(dest,bytes,{flag: "wx"});
console.log(JSON.stringify({...ids,artifact: a.id,bytes: a.size_in_bytes,zip: a.digest,log: origin.log,receipt: sha256(bytes)}));

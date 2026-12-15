/** @file Reopen both original package sets to inspect the direct result of an actually observed export. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectLanguageFinPackage} from "./lib/candidate-language-fin-archives.mjs";
import {positiveExportResult,positiveResultObservation,positiveSource,resultClients,subtypeDonor} from "./lib/candidate-portable-subtype-result.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [reviewedFile,dest,...extra] = process.argv.slice(2);
assert.ok(reviewedFile && dest && !extra.length,"Expected: <authenticated callback-subtype review> <new output JSON>");
const git = (commit,path) => execFileSync("git",["show",commit+":"+path]);
const donorBytes = await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-callback-subtype.json",import.meta.url));
assert.equal(sha256(donorBytes),subtypeDonor);
const donor = JSON.parse(donorBytes), reviewBytes = await readFile(reviewedFile), review = JSON.parse(reviewBytes);
assert.equal(sha256(reviewBytes),donor.donorReview); assert.equal(donor.candidate,corpusCandidate);
const site = positiveExportResult(review), rows = {};
const lean = git(corpusCandidate,"tests/fixtures/onboarding/callback-subtypes/CallbackSubtypes.lean");
assert.equal(sha256(lean),positiveSource); assert.match(lean.toString(),/def callHost \(callback : Positive → Positive\) : Positive :=/u);
for(const {ext,digest} of Object.values(resultClients))
{
	assert.equal(sha256(git(donor.verifier,"scripts/fixtures/candidate-checked-callbacks/subtype."+ext)),digest);
}
for(const route of ["ordinary","reviewed"])
{
	const u = donor.uploads[route], row = donor.routes[route];
	const a = JSON.parse(execFileSync("gh",["api","repos/seanmorris/lean-bridge/actions/artifacts/"+u.id]));
	assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.size_in_bytes,a.digest,a.expired],
		[u.id,donor.run,donor.verifier,u.bytes,u.digest,false]);
	rows[route] = await withBoundedCandidateArchive(a,null,205,async root => {
		const raw = await readFile(join(root,"model.json")), m = JSON.parse(raw);
		assert.equal(sha256(raw),row.model); assert.equal(hashBindingIr(m.bindingIr),row.binding);
		assert.deepEqual(positiveExportResult(m.bindingIr),site);
		assert.equal(m.sourceIdentity.modules.find(v=>v.module==="CallbackSubtypes")?.source.sha256,positiveSource);
		const comparison = await readFile(join(root,"comparison.json")), c = JSON.parse(comparison);
		assert.equal(sha256(comparison),row.comparison);
		const handoff=join(root,"handoff"), {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		assert.equal(result.receiptSha256,row.receipt); assert.equal(receipt.source.treeSha256,row.sourceTree);
		const clients = {};
		for(const host of Object.keys(resultClients))
{
			const pkg = receipt.packages.find(v=>v.target===row.packages[host].target);
			const {facts} = await inspectLanguageFinPackage(handoff,pkg,route,"callback-subtype",review);
			assert.deepEqual(facts,row.packages[host]); assert.deepEqual(c.runs[host],row.runs[host]);
			clients[host] = positiveResultObservation(host,row);
}
		console.log(route + ": inspected actual Ruby and Rust models and both deployment locations");
		return {upload: u.id,receipt: row.receipt,model: row.model,binding: row.binding,site,clients};
	});
}
const bytes=canonicalJson({schemaVersion: 1,scope: "installed-portable-subtype-export-result",candidate: corpusCandidate,donor: subtypeDonor,source: positiveSource,rows});
await writeFile(resolve(dest),bytes,{flag: "wx"}); console.log("Verified direct subtype results: "+sha256(bytes));

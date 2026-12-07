/** @file Reuse the reviewed candidate npm ZIP for its separate owned-Subtype installed packages. */
import assert from "node:assert/strict";
import { readFile,realpath,rm,writeFile } from "node:fs/promises";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { checkedRecordValueIndexHostedDigest,extractCheckedRecordValueIndexHostedArtifact } from "../tests/helpers/checked-record-value-index-hosted-archive.mjs";
import { replayOwnedSubtypeJavaScriptHostedOutput } from "../tests/helpers/owned-subtype-javascript-hosted-output.mjs";

const [zip,output,...extra] = process.argv.slice(2);
assert.ok(zip && output && !extra.length,"Usage: replay-candidate-owned-subtype-npm <original npm ZIP> <new receipt>");
const dir = new URL("../docs/evidence/candidate-95fcc027/",import.meta.url);
const ledger = JSON.parse(await readFile(new URL("ledger.json",dir)));
const original = await readFile(new URL("javascript.json",dir));
const pin = ledger.receipts.find(r=>r.lane==="javascript").sha256;
assert.equal(sha256(original),pin);
const {candidate,scope,hosted} = JSON.parse(original);
assert.equal(candidate,ledger.candidate);
assert.equal(scope,"npm-owned-checked-records");
const path = await realpath(zip);
assert.equal(await checkedRecordValueIndexHostedDigest(path),hosted.artifact.sha256,"Not the reviewed original ZIP");
const extracted = await extractCheckedRecordValueIndexHostedArtifact(path);
try
{
	const replay = await replayOwnedSubtypeJavaScriptHostedOutput(extracted.root,candidate);
	assert.equal(replay.tests,12);
	assert.deepEqual(replay.accepted.routes.map(r=>r.route),["ordinary","reviewed"]);
	const receipt = {schemaVersion: 1,scope: "owned-subtype-npm-browser",candidate,sourceReceiptSha256: pin,hosted,replay};
	await writeFile(output,canonicalJson(receipt),{flag: "wx"});
	console.log("Verified ordinary and reviewed owned-Subtype npm/browser packages from run "+hosted.runId);
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

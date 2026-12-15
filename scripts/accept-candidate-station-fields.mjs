/** @file Authenticate the independent Station replay job, original upload and installed application observations. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {stationReceiptKeys,stationReceiptHash,stationVerification as verified} from "./lib/candidate-station-receipt.mjs";
const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const ids={run: verified.run,job: verified.job},spec={
	verifier: "93174adf2ed2002e50f21a7734bd55733be99a8f"
	, tag: "ci/vo1224-station-fields-replay/"
	, workflow: "candidate-station-fields-replay.yml"
	, title: "Reopen both Station handoffs and rerun the relocated PHP and Ruby applications"
	, steps: ["Verify frozen callers and install consumer tools without Lean","Reinstall original archives and run both isolated callers","Retain checked Station receipt only"]
	, groups: ["receipt"],uploads: {receipt: ["station-fields-verified-",4]}
	, /**
	 * Check the producer log sequence and the terminal receipt digest.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const end="Verified independent Station fields receipt ",complete=events.filter(e=>e.startsWith(end));assert.equal(complete.length,1);
		const comparison=complete[0].slice(end.length);assert.match(comparison,/^[a-f0-9]{64}$/u);
		const rows=["php","ruby"].map(lane=>lane+": both Station originals authenticated and both public callers passed cold and relocated");
		rows.push(complete[0]);assert.deepEqual(events.filter(e=>rows.includes(e)),rows);return {series: {},comparison};
	}
};
const origin=fetchCandidateTrialOrigin(spec,ids),a=origin.uploads.receipt;
assert.deepEqual([a.id,a.size_in_bytes,a.digest,origin.log,origin.comparison],[verified.artifact,verified.bytes,verified.zip,verified.log,stationReceiptHash]);
const bytes=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await readdir(root),["receipt.json"]);const raw=await readFile(join(root,"receipt.json")),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),origin.comparison);console.log(JSON.stringify(stationReceiptKeys(r)));return raw;
});
await writeFile(dest,bytes,{flag: "wx"});
console.log(JSON.stringify({...ids,artifact: a.id,bytes: a.size_in_bytes,zip: a.digest,log: origin.log,receipt: sha256(bytes)}));

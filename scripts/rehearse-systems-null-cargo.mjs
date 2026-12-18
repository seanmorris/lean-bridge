/** @file Reinstall the exact historical HostNull crates by name before scheduling repaired native builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {namedSystemsNullRust} from "./lib/repaired-systems-null.mjs";
const [out,...rest]=process.argv.slice(2);assert.ok(out&&!rest.length);
const raw=await readFile(new URL("../docs/evidence/successor-c601940/systems-host-null.json",import.meta.url)),parent=JSON.parse(raw);
assert.equal(sha256(raw),"3684a6cc86bfc6f2ceeea4cf51a71bb5df77a32e3e79140a5414305b80049672");
const {provenance,candidate,verifier}=parent,rows={};
const log=corpusApi("jobs/"+provenance.job+"/logs");assert.equal(sha256(log),provenance.logSha256);
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const caller=execFileSync("git",["show",candidate+":tests/fixtures/host-null-consumers/rust.rs"],{cwd: fileURLToPath(new URL("../",import.meta.url))});
for(const [route,record] of Object.entries(parent.records))
{
	const {upload}=record,a=JSON.parse(corpusApi("artifacts/"+upload.id));
	assert.deepEqual([a.id,a.name,a.workflow_run.id,a.workflow_run.head_sha,a.size_in_bytes,a.digest,a.expired],[upload.id,"candidate-systems-host-null-"+route+"-"+candidate+"-"+verifier,provenance.run,verifier,upload.bytes,upload.digest,false]);checkUploadEvent(events,a);
	rows[route]=await withBoundedCandidateArchive(a,null,300,async dir=>{
		const handoff=join(dir,"first/handoff"),dep=join(dir,"first/dependency-handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const vendor=JSON.parse(await readFile(join(dir,"first/report.json"))).rustDependencies;
		assert.deepEqual([result.receiptSha256,vendor.sha256,sha256(caller)],[record.facts.receipt,record.facts.artifacts["dependency-handoff/rust-dependencies.tar.gz"],record.local.direct.rust.caller]);
		return namedSystemsNullRust({handoff,receipt,dep,vendor,data: record.packages,source: p=>{assert.equal(p,"rust");return caller;}});
	});console.log(route+": original and nested boundary callers passed after removing the Cargo feed");
}
const bytes=canonicalJson({scope: "historical-host-null-named-cargo",parent: sha256(raw),candidate,rows});await writeFile(resolve(out),bytes,{flag: "wx"});console.log(sha256(bytes));

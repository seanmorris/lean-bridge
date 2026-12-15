/** @file Authenticate one fresh pair of five-host field or callback transcripts and its original positions. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {stockNpmAuditUpload} from "./lib/stock-npm-audit-upload.mjs";
import {checkGuardedFieldReports} from "./lib/stock-npm-field-audit.mjs";

const [suite,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);
const verifier="371788ba86dbfa232157070c6f11f9f85897181f",runId=49463717670;
const {a,events,hosted}=stockNpmAuditUpload({
	runId,verifier,tag: "fields"
	, title: "Guard installed signature clients / "+suite
	, steps: [
		"Check out the diagnostic guard and the two pinned receipts"
		, "Check out the immutable downstream fixture kit"
		, "Install only the locked consumer tools and browsers"
		, "Reinstall historical field and callback clients"
		, "Reinstall repaired field and callback clients"
		, "Retain completed observations even when a sibling fails"
	]
	, name: "stock-npm-signatures-"+suite+"-"+verifier
});
const report=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual((await readdir(root)).sort(),["control.json","repair.json"]);
	const control=await readFile(join(root,"control.json")),repair=await readFile(join(root,"repair.json"));
	return checkGuardedFieldReports(suite,{control,repair});
});
const marker=" six guarded browser applications ";
const lines=Object.entries(report.records).map(([mode,r])=>suite+" "+mode+marker+r.parent+" "+r.digest);
assert.deepEqual(events.filter(line=>line.includes(marker)),lines);
const receipt=canonicalJson({scope: "hosted-stock-npm-field-process-audit",suite,hosted,...report});
await writeFile(out,receipt,{flag: "wx"});
console.log(suite,"verified six guarded browser applications per product",sha256(receipt));

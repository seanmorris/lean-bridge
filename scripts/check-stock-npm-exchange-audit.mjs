/** @file Check the authenticated first-attempt exchange upload against the entire original client reports. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {stockNpmAuditUpload} from "./lib/stock-npm-audit-upload.mjs";
import {expectedExchangeReports,exchangeAuditOrigin} from "./lib/stock-npm-exchange-audit.mjs";

const [suite,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);
const expected=await expectedExchangeReports(suite);
const {runId,verifier,tag}=exchangeAuditOrigin(suite);
const {a,hosted}=stockNpmAuditUpload({
	runId,verifier,tag
	, title: "Guard installed signature clients / "+suite
	, name: "stock-npm-signatures-"+suite+"-"+verifier
	, steps: [
		"Check out the diagnostic guard and the two pinned receipts"
		, ...["ticket","tariff","application-callbacks"].includes(suite)?["Read the original exchange entry without fetching full history"]:[]
		, "Check out the immutable downstream fixture kit"
		, "Install only the locked consumer tools and browsers"
		, ...suite==="workshop-io"?[]:["Reinstall historical exchange and iterator clients"]
		, "Reinstall repaired exchange and iterator clients"
		, "Retain completed observations even when a sibling fails"
	]
});
const records=await withBoundedCandidateArchive(a,null,4,async root=>{
	const names=(await readdir(root)).sort();
	assert.deepEqual(names,Object.keys(expected).sort());
	const digests={};
	for(const file of names)digests[file]=sha256(await readFile(join(root,file)));
	assert.deepEqual(digests,expected);return digests;
});
const bytes=canonicalJson({suite,hosted,records});
await writeFile(out,bytes,{flag: "wx"});console.log(suite,"verified all installed transcripts",sha256(bytes));

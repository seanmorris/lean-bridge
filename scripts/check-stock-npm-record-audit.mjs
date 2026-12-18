/** @file Reconcile first-attempt guarded record installs with both retained producer and replay transcripts. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {repairedRecordInventory} from "./lib/repaired-npm-record-inventory.mjs";
import {stockNpmAuditUpload} from "./lib/stock-npm-audit-upload.mjs";
import {recordSuites} from "./lib/successor-npm-record-origin.mjs";

const [suite,out,...extra]=process.argv.slice(2);
assert.ok(recordSuites.includes(suite)&&out&&!extra.length);
const verifier="c9dd0f8af0c63d1827fd15222bc196d35ace47c5",runId=49461871806;
const {a,hosted,events}=stockNpmAuditUpload({
	runId,verifier,tag: "records"
	, title: "Guard installed signature clients / "+suite
	, steps: [
		"Check out the diagnostic guard and the two pinned receipts"
		, "Read the historical record sources without fetching full history"
		, "Check out the immutable downstream fixture kit"
		, "Install only the locked consumer tools and browsers"
		, "Reinstall historical record clients"
		, "Reinstall repaired record clients"
		, "Retain completed observations even when a sibling fails"
	]
	, name: "stock-npm-signatures-"+suite+"-"+verifier
});
const read=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
const old=await read("successor-c601940/npm-"+suite+"-hosted"),corpus=await read("package-repair-f3376a0/npm-original-corpus");
const records=await withBoundedCandidateArchive(a,null,2,async root=>{
	assert.deepEqual((await readdir(root)).sort(),["control.json","repair.json"]);
	const control=await readFile(join(root,"control.json")),repair=await readFile(join(root,"repair.json"));
	const {positions}=repairedRecordInventory(suite,old,control,corpus,repair,new Set());
	const prefix=suite+" verified "+positions.length+" installed positions: ";
	assert.deepEqual(events.filter(line=>line.startsWith(suite+" verified ")),[prefix+sha256(control),prefix+sha256(repair)]);
	return {control: sha256(control),repair: sha256(repair),positions: sha256(canonicalJson(positions))};
});
const receipt=canonicalJson({scope: "hosted-stock-npm-record-process-audit",suite,hosted,records});
await writeFile(out,receipt,{flag: "wx"});
console.log(suite,"verified guarded historical and repaired installations",sha256(receipt));

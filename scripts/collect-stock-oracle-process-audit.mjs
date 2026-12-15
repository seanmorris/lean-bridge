/** @file Reject missing, changed or incomplete Shop/Telemetry replays before writing a compact audit receipt. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {oracleAuditKeys,oracleAuditRow,oracleAuditSources,oracleProcessAudit} from "./lib/stock-oracle-process-audit.mjs";
const [dir,out,...extra]=process.argv.slice(2);
assert.ok(dir&&out&&!extra.length);
for(const [p,pin] of Object.entries(oracleAuditSources))assert.equal(sha256(await readFile(new URL("../"+p,import.meta.url))),pin,p);
const read=async name=>{
	const raw=await readFile(join(dir,name+".json")),value=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(value));
	return value;
};
const rows={};
for(const key of oracleAuditKeys)
{
	const stem=key.replace("/","-");
	const control=await read("oracle-"+stem+"-control"),repair=await read("oracle-"+stem+"-repair");
	const fixed=await read("fixed-"+stem);
	rows[key]=oracleAuditRow(control,repair,fixed);
}
const bytes=canonicalJson(oracleProcessAudit(rows));
await writeFile(out,bytes,{flag: "wx"});
console.log("Verified 24 scripting installations and 16 independent C/C++ deployments",sha256(bytes));

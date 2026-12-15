/** @file Retain the seven authenticated field and callback job receipts without duplicating the product reports. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockFieldSuites} from "./lib/stock-npm-field-origin.mjs";
import {checkFieldAuditBatch} from "./lib/stock-npm-field-audit.mjs";

const [root,out,...extra]=process.argv.slice(2),reports={};
assert.ok(out&&!extra.length);
for(const suite of stockFieldSuites)
{
	const raw=await readFile(join(root,"fields-"+suite+".json"),"utf8");
	reports[suite]=JSON.parse(raw);assert.equal(canonicalJson(reports[suite]),raw);
}
await checkFieldAuditBatch(reports);
const bytes=canonicalJson(reports);
await writeFile(out,bytes,{flag: "wx"});
console.log("Checked all seven guarded field and callback suites",sha256(bytes));

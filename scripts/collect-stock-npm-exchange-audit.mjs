/** @file Assemble the independently authenticated stock exchange and iterator uploads. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkExchangeAudit,exchangeSuites} from "./lib/stock-npm-exchange-audit.mjs";

const [root,out,...extra]=process.argv.slice(2),reports={};
assert.ok(out&&!extra.length);
for(const suite of exchangeSuites)
{
	const bytes=await readFile(join(root,"exchanges-"+suite+".json"),"utf8");
	reports[suite]=JSON.parse(bytes);assert.equal(canonicalJson(reports[suite]),bytes);
}
await checkExchangeAudit(reports);
const bytes=canonicalJson(reports);
await writeFile(out,bytes,{flag: "wx"});console.log("Verified all seven exchange and iterator jobs",sha256(bytes));

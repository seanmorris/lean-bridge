/** @file Retain both authenticated downstream reports without repeating the same six complete client rows. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockCorpusAudit} from "./lib/stock-npm-corpus-audit.mjs";

const [root,out,...extra]=process.argv.slice(2),records={};
assert.ok(out&&!extra.length);
for(const mode of ["historical","repaired"])
{
	const raw=await readFile(join(root,"corpus-"+mode+".json"),"utf8"),r=JSON.parse(raw);
	assert.equal(canonicalJson(r),raw);assert.equal(r.named.rows.length,6);
	records[mode]=r;
}
const receipt=canonicalJson(await stockCorpusAudit(records));
await writeFile(out,receipt,{flag: "wx"});
console.log("Retained both guarded five-host corpus replays",sha256(receipt));

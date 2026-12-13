/** Archive a complete pair of independent stock controls; refuse to overwrite earlier evidence. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockEnvelopeControls,stockEnvelopeRoutes} from "./lib/stock-recursive-envelope-evidence.mjs";
const [mode,dir,out,...extra]=process.argv.slice(2);assert.ok(mode==="--control"&&dir&&out&&!extra.length,"Expected --control RECEIPT_DIRECTORY NEW_FILE");
const records=[];
for(const route of stockEnvelopeRoutes){
	const bytes=await readFile(join(dir,route+"-stock.json")),r=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(r));records.push(r);
}
const sites=checkStockEnvelopeControls(records),bytes=canonicalJson({scope:"stock-recursive-envelope-controls",records,sites});
await writeFile(out,bytes,{flag:"wx"});console.log("Verified",sites.length,"historical field positions; SHA-256",sha256(bytes));

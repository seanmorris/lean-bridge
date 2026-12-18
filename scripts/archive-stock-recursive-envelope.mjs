/** @file Archive a complete pair of independent stock controls; refuse to overwrite earlier evidence. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockEnvelopeControls,qualifyStockEnvelope,stockEnvelopeRoutes} from "./lib/stock-recursive-envelope-evidence.mjs";
import {envelopeStockOrigin,envelopeStockPin,repairedEnvelopeOrigin} from "./lib/stock-recursive-envelope-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,dir,out,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&dir&&out&&!extra.length,"Expected --control or --repair RECEIPT_DIRECTORY NEW_FILE");
const records=[];
for(const route of stockEnvelopeRoutes)
{
	const bytes=await readFile(join(dir,route+"-stock.json")),r=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(r));records.push(r);
}
const {verifier,run,job}=repairedEnvelopeOrigin,origin=repair?envelopeStockPin(envelopeStockOrigin(workshopPackageProduct,verifier,{run,job})):null;
const sites=repair?qualifyStockEnvelope(JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/recursive-envelope-stock-controls.json",import.meta.url))),records,origin,new Set()):checkStockEnvelopeControls(records);
const bytes=canonicalJson({scope: repair?"stock-recursive-envelope-installs":"stock-recursive-envelope-controls",records,sites,...repair?{origin}:{}});
await writeFile(out,bytes,{flag: "wx"});console.log("Verified",sites.length,repair?"repaired":"historical","field positions; SHA-256",sha256(bytes));

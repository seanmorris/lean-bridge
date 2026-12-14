/** @file Preserve three completed local stock installations without relabeling them as new hosted executions. */
import assert from "node:assert/strict";
import {copyFile,readFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockZendInstallationResult} from "./lib/stock-zend-signature-results.mjs";
import {callbackCompilerPacket} from "./lib/stock-zend-callback-evidence.mjs";
const [destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const packet=callbackCompilerPacket(),pins={"fin-ordinary-control": "a5240026112b58b56241b00a09f3bf8c3ba39f9569e7f6a20a7459e844b31df7","fin-reviewed-control": "1baa519a9c300c708aaddad523d62a76ada20e9e42ca0da8b705cdf90b8b6d45","subtype-ordinary-control": "ddab39cb944a82b96d04359fe4389b61e24bc3eccd14cfd7538bf0bedecaf495"};for(const [name,pin]of Object.entries(pins))
{
	const file=new URL("../tests/fixtures/repaired-zend-callbacks/stock-controls/"+name+".json",import.meta.url),raw=await readFile(file),r=JSON.parse(raw);assert.equal(sha256(raw),pin);assert.equal(raw.toString(),canonicalJson(r));const row=packet.control.records[r.suite][r.route];assert.equal(r.compiler,sha256(canonicalJson(row)));checkStockZendInstallationResult("callback-"+r.suite,r.stock,row.packages.zend,{release: row.trials.first.release,expectations: row.expectations});await copyFile(file,join(resolve(destination),name+".json"));console.log("Preserved completed local control "+name+" "+pin);
}

/** @file Combine original npm suite receipts after checking their hosted identity and installed calls. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {npmSignatureSuites} from "./lib/successor-npm-signature-origin.mjs";
import {npmSignatureInventory} from "./lib/successor-npm-signature-inventory.mjs";

const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length,"Expected RECEIPT_DIRECTORY NEW_BUNDLE");
const suites={};for(const suite of npmSignatureSuites)
{
	const raw=await readFile(join(dir,suite+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));suites[suite]=r;
}
const positions=npmSignatureInventory(suites),raw=canonicalJson({scope: "successor-installed-npm-signatures",suites,positions});
await writeFile(out,raw,{flag: "wx"});console.log(positions.length+" distinct npm signature and value positions: "+sha256(raw));

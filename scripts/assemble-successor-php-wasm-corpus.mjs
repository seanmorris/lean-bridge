/** @file Combine original PHP-Wasm receipts with the separate offline consumer checks, without rebuilding the product. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpWasmCorpusPositions,phpWasmCorpusUploads} from "./lib/successor-php-wasm-observations.mjs";

const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length,"Expected RECEIPT_DIRECTORY NEW_BUNDLE");
const read=async name=>{const raw=await readFile(join(dir,name+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));return r;};
const suites={},all=new Set();
for(const slug of Object.keys(phpWasmCorpusUploads))
{
	const hosted=await read("php-wasm-"+slug),install=await read("install-"+slug);
	const positions=phpWasmCorpusPositions(slug,hosted,install);
	suites[slug]={hosted,install,positions};for(const id of positions)all.add(id);
}
const result=canonicalJson({scope: "paired-successor-php-wasm-corpus",suites,positions: [...all].sort()});
await writeFile(out,result,{flag: "wx"});console.log(all.size+" distinct PHP-Wasm positions: "+sha256(result));

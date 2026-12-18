/** @file Combine original PHP-Wasm receipts with the separate offline consumer checks, without rebuilding the product. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpWasmCorpusPositions,phpWasmCorpusUploads} from "./lib/successor-php-wasm-observations.mjs";
import {phpWasmReplayArgs} from "./lib/successor-php-wasm-origin.mjs";
import {repairedPhpWasmDeliveries} from "./lib/repaired-php-wasm-deliveries.mjs";

const {args,repair,unified,run,job}=phpWasmReplayArgs(process.argv.slice(2)),[dir,out,...extra]=args;assert.ok(dir&&out&&!extra.length&&(!unified||repair),"Expected [--repair RUN JOB] RECEIPT_DIRECTORY NEW_BUNDLE");
const read=async name=>{const raw=await readFile(join(dir,name+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));return r;};
const suites={},all=new Set();
for(const slug of Object.keys(phpWasmCorpusUploads))
{
	const hosted=await read("php-wasm-"+slug),install=await read("install-"+slug);
	const positions=phpWasmCorpusPositions(slug,hosted,install,repair?{run,job,upload: hosted.hosted.upload}:null);
	suites[slug]={hosted,install,positions};for(const id of positions)all.add(id);
}
const positions=[...all].sort(),comparison=repair?repairedPhpWasmDeliveries(await readFile(new URL("../docs/evidence/successor-c601940/php-wasm-corpus-hosted.json",import.meta.url)),suites,{run,job}):null;
if(repair)assert.deepEqual(comparison.positions,positions);
const result=canonicalJson({scope: repair?"paired-repaired-php-wasm-corpus":"paired-successor-php-wasm-corpus",suites,positions,...repair?{deliveries: comparison.deliveries}:{}});
await writeFile(out,result,{flag: "wx"});console.log(all.size+" distinct PHP-Wasm positions: "+sha256(result));

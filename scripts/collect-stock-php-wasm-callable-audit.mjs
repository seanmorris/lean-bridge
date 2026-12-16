/** @file Retain only a complete pair of PHP-Wasm callable or field replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpWasmCallableAudit,phpWasmFieldAudit} from "./lib/stock-php-wasm-callable-audit.mjs";

const fields=process.argv[2]==="--fields";
const [control,repair,output,...rest]=process.argv.slice(fields?3:2);
assert.ok(output&&!rest.length,"Expected [--fields] HISTORICAL REPAIRED NEW_AUDIT");
const read=async path=>{
	const raw=await readFile(path,"utf8"),report=JSON.parse(raw);
	assert.equal(raw,canonicalJson(report));
	return report;
};
const pair={historical: await read(control),repaired: await read(repair)};
const positions=await (fields?phpWasmFieldAudit:phpWasmCallableAudit)(pair);
const raw=output.endsWith(".gz")?gzipSync(canonicalJson(pair),{level: 9}):canonicalJson(pair);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"existing positions",sha256(raw));

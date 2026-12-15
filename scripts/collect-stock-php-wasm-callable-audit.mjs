/** @file Retain only a complete pair of original PHP-Wasm callable replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpWasmCallableAudit} from "./lib/stock-php-wasm-callable-audit.mjs";

const [control,repair,output,...rest]=process.argv.slice(2);
assert.ok(output&&!rest.length,"Expected HISTORICAL REPAIRED NEW_AUDIT");
const read=async path=>{
	const raw=await readFile(path,"utf8"),report=JSON.parse(raw);
	assert.equal(raw,canonicalJson(report));
	return report;
};
const pair={historical: await read(control),repaired: await read(repair)};
const positions=await phpWasmCallableAudit(pair),raw=canonicalJson(pair);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"existing positions",sha256(raw));

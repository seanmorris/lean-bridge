/** @file Retain only a complete pair of PHP-Wasm callable or field replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpWasmCallableAudit,phpWasmFieldAudit,phpWasmNullAudit} from "./lib/stock-php-wasm-callable-audit.mjs";

const options=new Map([["--fields",phpWasmFieldAudit],["--host-null",phpWasmNullAudit]]);
const audit=options.get(process.argv[2])??phpWasmCallableAudit;
const [control,repair,output,...rest]=process.argv.slice(audit===phpWasmCallableAudit?2:3);
assert.ok(output&&!rest.length,"Expected [--fields|--host-null] HISTORICAL REPAIRED NEW_AUDIT");
const read=async path=>{
	const raw=await readFile(path,"utf8"),report=JSON.parse(raw);
	assert.equal(raw,canonicalJson(report));
	return report;
};
const pair={historical: await read(control),repaired: await read(repair)};
const positions=await audit(pair);
const raw=output.endsWith(".gz")?gzipSync(canonicalJson(pair),{level: 9}):canonicalJson(pair);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"existing positions",sha256(raw));

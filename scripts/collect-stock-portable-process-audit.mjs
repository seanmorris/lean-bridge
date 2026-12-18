/** @file Collect and independently reconstruct the named Python, Ruby, Perl and Rust applications. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {portableProcessAudit} from "./lib/stock-portable-process-audit.mjs";

const [suite,dir,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const receipt=await portableProcessAudit(suite,async name=>{
	const raw=await readFile(join(dir,name+".json"),"utf8"),value=JSON.parse(raw);
	assert.equal(canonicalJson(value),raw);
	return value;
});
const bytes=canonicalJson(await portableProcessAudit(suite,receipt));
await writeFile(out,bytes,{flag: "wx"});
console.log(suite,receipt.positions.length,"existing positions",sha256(bytes));

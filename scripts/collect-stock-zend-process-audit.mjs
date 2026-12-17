/** @file Compare guarded PHP application records without replacing the original release. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendProcessAudit} from "./lib/stock-zend-process-audit.mjs";
import {phpExactAudit,zendAuthorAudit,zendInstallAudit} from "./lib/stock-php-exact-audit.mjs";
import {readStockTicketTrace} from "./lib/stock-zend-ticket-trace.mjs";
import {readStockGaugeTrace} from "./lib/stock-zend-gauge-trace.mjs";

const [suite,dir,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);
if(["exact","subtype","callbacks","workers","recursive","owners"].includes(suite))
{
	const load=file=>readFile(join(dir,file));
	const result=suite==="exact"?await phpExactAudit(load)
		:await (["subtype","callbacks"].includes(suite)?zendAuthorAudit:zendInstallAudit)(suite,load);
	const record=suite==="exact"?result.record:result;
	const raw=suite==="owners"
		?gzipSync(canonicalJson(await zendInstallAudit(suite,record)),{level: 9})
		:canonicalJson(record);
	await writeFile(out,raw,{flag: "wx"});
	console.log(suite,result.positions.length,"existing positions",sha256(raw));
	process.exit(0);
}
const read=async file=>{
	const text=await readFile(file,"utf8"),value=JSON.parse(text);
	assert.equal(text,canonicalJson(value));
	return value;
};
const receipt=await zendProcessAudit(suite,async name=>{
	const file=join(dir,"guarded-zend-"+suite+"-"+name+".json");
	const execution=await read(file),capture=await read(file+".metadata");
	if(suite==="envelope")return {execution,capture};
	const reader=suite==="ticket"?readStockTicketTrace:readStockGaugeTrace;
	return {execution,capture,trace: await reader(file+".parts",execution.stock)};
});
const bytes=gzipSync(canonicalJson(await zendProcessAudit(suite,receipt,true)),{level: 9});
await writeFile(out,bytes,{flag: "wx"});
console.log(suite,receipt.positions.length,"existing positions",sha256(bytes));

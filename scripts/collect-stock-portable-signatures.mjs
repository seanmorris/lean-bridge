/** @file Collect six independently installed packages after validating the corresponding producer and author route. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockPortableSignatures} from "./lib/stock-portable-signatures.mjs";
const [dir,kind,suite,out,...more]=process.argv.slice(2);assert.ok(out&&!more.length&&["control","repaired"].includes(kind)&&["defaults","dependent"].includes(suite));
const read=async p=>JSON.parse(await readFile(p)),stem=kind+"-"+suite,producer=await read(join(dir,stem+".json")),rows=[];
for(const route of ["ordinary-source","reviewed-ir"])
{
	const d=join(dir,stem,route),origin=await read(join(d,"origin.json")),receipt=await read(join(d,"handoff/package-set-receipt.json"));
	const applications=await Promise.all(["python","ruby","rust"].map(h=>read(join(dir,stem+"-"+route+"-"+h+".json"))));rows.push({route,origin,receipt,applications});
}
assert.equal(producer.scope.startsWith("repaired-"),kind==="repaired");await checkStockPortableSignatures(suite,producer,rows);
const b=canonicalJson({scope: "stock-installed-portable-signatures",product: producer.candidate,suite,rows});await writeFile(out,b,{flag: "wx"});console.log(suite,kind,sha256(b));

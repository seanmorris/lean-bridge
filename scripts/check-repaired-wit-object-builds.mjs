/** @file Join both sets of original CLI capture records to the shipped Wasmtime component receipts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkWitObjectRoots} from "./lib/repaired-wit-object-builds.mjs";
const [root,...extra]=process.argv.slice(2);assert.ok(root&&!extra.length);
const dirs=[];for(const suite of ["exchange","meters"])
{
	const records=[],rows=[];
	for(const round of ["first","second"])
	{
		const dir=join(root,suite,round),raw=await readFile(join(dir,"build-captures.json")),c=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(c));
		records.push(c);rows.push(JSON.parse(await readFile(join(dir,"author.json"))).rows);
		console.log("WIT object captures",suite,round,sha256(raw));
	}
	dirs.push(...checkWitObjectRoots(suite,records,rows));
}
assert.equal(new Set(dirs).size,20);console.log("Verified ten cache-off CLI builds across twenty separate author/output directories");

/** @file Assemble both authenticated synchronous npm uploads after their independent online and offline runs. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {syncGapParents} from "./lib/repaired-npm-gap-deliveries.mjs";
import {repairedSyncGapInventory} from "./lib/repaired-npm-gap-inventory.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length);
const previous={},suites={};
for(const module of Object.keys(syncGapParents))
{
	const name=module.toLowerCase();previous[module]=await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-"+name+".json",import.meta.url));
	const raw=await readFile(join(dir,name+".json"),"utf8");suites[module]=JSON.parse(raw);assert.equal(raw,canonicalJson(suites[module]));
}
const positions=repairedSyncGapInventory(previous,suites);
const bytes=canonicalJson({scope: "reinstalled-sync-iterator-and-host-object-field",suites,positions});await writeFile(out,bytes,{flag: "wx"});
console.log(positions.length+" installed cases: "+sha256(bytes));

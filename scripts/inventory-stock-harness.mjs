/** @file Write read-only stock process/helper discovery for the complete final acceptance audit; unresolved helpers remain visible, not assumed safe. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {inventoryStockHarness,packageRepairHarnessRoots} from "./lib/stock-harness-inventory.mjs";

const [destination,...additional]=process.argv.slice(2);
assert.ok(destination);
const root=fileURLToPath(new URL("../",import.meta.url));
if(additional[0]==="--package-repair")
{
	additional.shift();
	additional.push(...await packageRepairHarnessRoots(root));
}
const result=await inventoryStockHarness(root,additional),raw=canonicalJson(result);
await writeFile(destination,raw,{flag: "wx"});
console.log(JSON.stringify({
	roots: result.roots.length,files: Object.keys(result.files).length
	, launches: result.launches.length
	, guardCalls: result.guardCalls.length
	, toolCalls: result.toolCalls.length
	, captureCalls: result.captureCalls.length
	, callerMustCheckStderr: result.captureCalls.length+result.guardCalls.filter(site=>site.stderr==="caller-must-check").length
	, dynamic: Object.values(result.files).reduce((n,v)=>n+v.dynamic.length,0)
	, sha256: sha256(raw)
}));

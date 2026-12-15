/** @file Combine the four separately recorded consumers without granting a historical control repaired credit. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalDirectSubtype} from "./lib/repaired-direct-subtype-inputs.mjs";
import {checkStockSubtypeRelease} from "./lib/repaired-direct-subtype-installs.mjs";
const [dir,kind,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length&&["control","repaired"].includes(kind));
const parse=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(canonicalJson(v),b.toString());return v;};
const stage=await parse(join(dir,kind,"stage.json")),apps={};assert.equal(stage.builds===null,kind==="control");
for(const p of ["dotnet","php-native","ruby","rust"])apps[p]=await parse(join(dir,kind+"-"+p+".json"));
const result={stage,apps};checkStockSubtypeRelease(await originalDirectSubtype(),result);
const b=canonicalJson(result);await writeFile(out,b,{flag: "wx"});console.log("Verified 8 named component installs, two callers per route, before and after relocation:",sha256(b));

/** @file Retain only new application observations, linked to the exact existing package and build receipt. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedWordKeys,summarizeWordRoute} from "./lib/stock-nested-maven-word.mjs";
import {nestedMavenStockInstalls} from "./lib/stock-nested-maven-evidence.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length);
const read=async p=>{const b=await readFile(p),r=JSON.parse(b);assert.equal(canonicalJson(r),b.toString());return r;};
const base=await read(new URL("../docs/evidence/package-repair-f3376a0/nested-maven-stock-installs.json",import.meta.url)),routes=[];
for(const route of ["ordinary","reviewed"])routes.push(summarizeWordRoute(base,await read(join(dir,route+"-full-word.json"))));
const r={product: base.product,scope: "stock-maven-subtype-fields",parent: nestedMavenStockInstalls,routes};
assert.equal((await nestedWordKeys(base,r,new Set())).length,4);
const raw=canonicalJson(r);await writeFile(out,raw,{flag: "wx"});console.log("Verified independent Packet.word restores",sha256(raw));

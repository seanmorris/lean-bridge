/** @file Retain full canonical evidence for four by-name installs of both original Java and Kotlin callers. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedMavenRoutes} from "./lib/nested-maven-controls.mjs";
import {checkStockNestedMavenRoutes,nestedMavenStockControl} from "./lib/stock-nested-maven-evidence.mjs";
const [mode,dir,out,...rest]=process.argv.slice(2),repair=mode==="--repair";
assert.ok(out&&!rest.length&&(repair||mode==="--control"),"Expected --control|--repair ROUTE_RECEIPT_DIR NEW_JSON_FILE");
const canonical=async path=>{const b=await readFile(path),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const routes=await Promise.all(nestedMavenRoutes.map(r=>canonical(join(dir,r+".json"))));
const prior=repair?await canonical(new URL("../docs/evidence/package-repair-f3376a0/nested-maven-stock-controls.json",import.meta.url)):null;
if(repair)assert.equal(sha256(canonicalJson(prior)),nestedMavenStockControl);
const sites=await checkStockNestedMavenRoutes(routes,repair,prior?.routes);
const b=canonicalJson({scope: "stock-installed-nested-maven-applications",product: routes[0].product,sites,routes});
await writeFile(out,b,{flag: "wx"});console.log("8 by-name installs and relocations, 20 distinct witnessed positions (including existing Fin fields)",sha256(b));

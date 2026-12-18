/** @file Capture the PHP-Wasm Prices build for one author route. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
import {collectZendPriceBuild} from "./lib/repaired-zend-price-builds.mjs";
const out=process.env.LEAN_BRIDGE_PRICE_COMPILATIONS;assert.ok(out);
observeOracleBuilds(process.cwd(),async(...args)=>{const row=await collectZendPriceBuild(...args);await writeFile(join(out,row.route+".json"),canonicalJson(row),{flag: "wx"});},true,"php-wasm-tariff-installed.mjs");

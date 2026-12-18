/** @file Seal both original uploads and independent consumer trials without inferring coverage from generated declarations. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {repairedIteratorCases} from "./lib/repaired-iterator-inventory.mjs";
const [controlFile,producerFile,appsFile,out,...more]=process.argv.slice(2);assert.ok(out&&!more.length);
const raw=async f=>{const b=await readFile(f),v=JSON.parse(b);assert.equal(canonicalJson(v),b.toString());return v;};
const control=await readFile(controlFile),producer=await raw(producerFile),apps=await raw(appsFile);
const positions=await repairedIteratorCases(control,producer,apps,new Set()),b=canonicalJson({previousStock: JSON.parse(control),producer,apps,positions});
await writeFile(out,b,{flag: "wx"});console.log(positions.length,"installed iterator cases:",sha256(b));

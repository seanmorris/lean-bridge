/** @file Construct the durable receipt only after original hosted builds and separate stock applications agree. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {repairedStockSignatureCases,stockSignatureControls} from "./lib/repaired-native-signature-inventory.mjs";
import {repairedDependentSdkCases} from "./lib/repaired-dependent-sdk-inventory.mjs";
const [family,stage,application,dest,...rest]=process.argv.slice(2),fin=family==="dependent-fin";assert.ok((fin||Object.hasOwn(stockSignatureControls,family))&&dest&&!rest.length);
const raw=async path=>{const b=await readFile(path),obj=JSON.parse(b);assert.equal(b.toString(),canonicalJson(obj));return obj;};
const control=await readFile(new URL("../docs/evidence/package-repair-f3376a0/native-"+(fin?"dependent":stockSignatureControls[family].stem)+"-signature-control.json",import.meta.url));
const producer=await raw(join(stage,"producer.json")),apps=await raw(application);
const positions=fin?await repairedDependentSdkCases(control,producer,apps,new Set()):await repairedStockSignatureCases(family,control,producer,apps,new Set());
const out=canonicalJson({producer,applications: apps,positions});await writeFile(dest,out,{flag: "wx"});console.log(family,positions.length,"installed cases",sha256(out));

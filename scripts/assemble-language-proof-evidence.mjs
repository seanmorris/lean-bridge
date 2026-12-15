/** @file Write a language receipt only when the two real public installations qualify together. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {languageProofPositions} from "./lib/repaired-language-proof-inventory.mjs";
const [root,profile,dest,...extra]=process.argv.slice(2);assert.ok(root&&dest&&!extra.length);
const read=async p=>{const bytes=await readFile(join(root,p)),r=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(r));return r;};
const releases={};for(const k of ["earlier","repaired"])
{const dir=k+"-"+profile;releases[k]={producer: await read(dir+"/producer.json"),application: await read(dir+".json")};}
const positions=languageProofPositions(profile,releases,new Set()),raw=canonicalJson({profile,positions,releases});
await writeFile(dest,raw,{flag: "wx"});console.log(profile,positions.length,sha256(raw));

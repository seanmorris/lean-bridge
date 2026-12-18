/** @file Retain complete stock-cpanm installs only when every ABI, delivery mode and author route passed. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockWorkerMatrix,stockWorkerCombinations} from "./lib/repaired-cpan-worker-consumers.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [kind,dir,producerPath,out,...extra]=process.argv.slice(2);
assert.ok(["old","repair"].includes(kind)&&out&&!extra.length);const raw=await readFile(producerPath),producer=JSON.parse(raw);
if(kind==="old")assert.equal(sha256(raw),"9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e");
else assert.deepEqual([producer.scope,producer.candidate,producer.hosted.run,producer.hosted.job],["repaired-cpan-worker-producer",workshopPackageProduct,49037245110,150834927138]);
const rows=[];for(const [cfg,mode,route] of stockWorkerCombinations)rows.push(JSON.parse(await readFile(join(dir,[kind,route,cfg,mode].join("-")+".json"))));
checkStockWorkerMatrix(producer,rows);const receipt=canonicalJson({scope: kind==="old"?"historical-stock-cpan-worker-control":"repaired-stock-cpan-worker-installs",producer: sha256(raw),rows});
await writeFile(out,receipt,{flag: "wx"});console.log(rows.length+" stock CPAN installations and relocations: "+sha256(receipt));

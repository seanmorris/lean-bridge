/** @file Independently install one full original/repaired Envelope author and run all sixteen contexts on both physical placements. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendEnvelopeInputs} from "./lib/candidate-zend-envelope-inputs.mjs";
import {stockEnvelopeRoutes,stockEnvelopeReference} from "./lib/stock-zend-envelope-origin.mjs";
import {installStockEnvelope} from "./lib/stock-zend-envelope-clients.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
const [mode,checkout,staged,route,enginePath,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&stockEnvelopeRoutes.includes(route)&&destination&&!extra.length);const cwd=await realpath(checkout),stage=await realpath(staged),raw=await readFile(join(stage,"origin.json")),origin=JSON.parse(raw),pins={control: "4490e18b17e4948afed823789bfcd3b7bc1d74d579939448292a9c0a753e1c7b",repair: "9c828e20628810ad2aa6c817de256eb59fdb616ad8741d32aaa4bf92b8ccdfee"},hash=v=>sha256(canonicalJson(v)),product=repair?workshopPackageProduct:corpusCandidate;assert.equal(raw.toString(),canonicalJson(origin));assert.equal(sha256(raw),pins[repair?"repair":"control"]);assert.equal(origin.product,product);assert.equal(origin.reference,stockEnvelopeReference);const inputs=await zendEnvelopeInputs(cwd,product),row=origin.records[route];assert.deepEqual(JSON.parse(await readFile(join(stage,route,"record.json"))),row);const engine=await corpusPhpEngine(enginePath),blob=p=>execFileSync("git",["show",product+":"+p],{cwd,maxBuffer: 16<<20}),stock=await installStockEnvelope({handoff: join(stage,route,"first/handoff"),row,inputs,engine,blob,environment: {CHROMIUM_PATH: process.env.CHROMIUM_PATH}}),result={schemaVersion: 1,scope: "stock-php-wasm-complete-envelope-author",route,product,reference: stockEnvelopeReference,stage: sha256(raw),compiler: hash(row),stock};await writeFile(resolve(destination),canonicalJson(result),{flag: "wx"});console.log("Verified source-free full Envelope author "+hash(result));

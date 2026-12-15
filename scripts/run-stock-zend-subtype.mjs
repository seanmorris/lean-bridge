/** @file Independently install the full twelve-export scalar Subtype package by public npm/Composer names and exercise both original programs after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendSubtypeInputs} from "./lib/candidate-zend-subtype.mjs";
import {scalarSubtypeRoutes,scalarSubtypeHistory,scalarSubtypeControl} from "./lib/stock-zend-subtype-origin.mjs";
import {scalarSubtypeExpectations} from "./lib/stock-zend-subtype-packages.mjs";
import {installStockZendSignatures} from "./lib/stock-zend-signature-clients.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
const [mode,checkout,staged,route,enginePath,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&scalarSubtypeRoutes.includes(route)&&destination&&!extra.length);const cwd=await realpath(checkout),stage=await realpath(staged),raw=await readFile(join(stage,"origin.json")),origin=JSON.parse(raw),hash=v=>sha256(canonicalJson(v)),pins={control: "ea433d8ff2cab65aed2e913d5230bce25505dc476c9dd2617be96a73f27d33de",repair: "51b3dcf99c9211c6e68dd9481d395ac99b0a15480c00d7941f02768faa8a09fd"};assert.equal(raw.toString(),canonicalJson(origin));assert.equal(sha256(raw),pins[repair?"repair":"control"]);const product=repair?workshopPackageProduct:corpusCandidate;assert.equal(origin.product,product);const inputs=await zendSubtypeInputs(cwd,product),history=scalarSubtypeHistory(),row=origin.records[route];assert.deepEqual(JSON.parse(await readFile(join(stage,route,"record.json"))),row);const expectations=scalarSubtypeExpectations(history.routes[route],inputs);assert.deepEqual(row.expectations,expectations);const engine=await corpusPhpEngine(enginePath),blob=p=>execFileSync("git",["show",product+":"+p],{cwd,maxBuffer: 16<<20}),specimen={release: repair?row.release:row.trials.first.release,packages: row.packages,expectations};const stock=await installStockZendSignatures({id: "direct-subtype",handoff: join(stage,route,"first/handoff"),inputs,specimen,engine,blob,environment: {CHROMIUM_PATH: process.env.CHROMIUM_PATH}});const result={schemaVersion: 1,scope: "stock-php-wasm-direct-subtype-author",route,product,stage: sha256(raw),reference: scalarSubtypeControl,compiler: hash(row),stock};await writeFile(resolve(destination),canonicalJson(result),{flag: "wx"});console.log("Verified source-free stock scalar Subtype author "+hash(result));

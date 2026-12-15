/** @file Independently install and execute the full standalone Gauge/Sidekick public application without producer tools or a symlinked external interpreter. */
import assert from "node:assert/strict";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendGaugeInputs,zendGaugeReference} from "./lib/candidate-zend-gauge-inputs.mjs";
import {inspectStockGaugeHandoff} from "./lib/stock-zend-gauge-packages.mjs";
import {installStockGauge} from "./lib/stock-zend-gauge-clients.mjs";
import {checkStockGaugeInstallation} from "./lib/stock-zend-gauge-results.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
const [mode,checkout,staged,author,enginePath,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&["ordinary","reviewed"].includes(author)&&destination&&!extra.length);const cwd=await realpath(checkout),stage=await realpath(staged),dest=resolve(destination),raw=await readFile(join(stage,"origin.json")),origin=JSON.parse(raw),pins={control: "570d95eae3bd9b158f81d02b7b8bbfea224e4f738476190f805457d98f875fa8",repair: "2192029bc629b615203593ceb10295cbc18875d4b5a5be265f58f5c4090ad4b5"},pin=pins[repair?"repair":"control"],hash=v=>sha256(canonicalJson(v));assert.ok(pin,"Repaired compiler handoffs must be authenticated and pinned before stock execution");assert.equal(raw.toString(),canonicalJson(origin));assert.equal(sha256(raw),pin);const product=repair?workshopPackageProduct:corpusCandidate;assert.equal(origin.product,product);assert.equal(origin.reference,zendGaugeReference);const inputs=await zendGaugeInputs(cwd,product),primary=origin.records[author],peer=origin.records.peer;for(const [route,row]of [[author,primary],["peer",peer]])
{
	assert.deepEqual(JSON.parse(await readFile(join(stage,route,"record.json"))),row);const reopened=await inspectStockGaugeHandoff(join(stage,route,"first/handoff"),route,inputs);assert.deepEqual(reopened.release,row.release);
}const engine=await corpusPhpEngine(enginePath),parts=dest+".parts";await mkdir(parts);let sequence=0;const record=async observation=>{await writeFile(join(parts,String(sequence++).padStart(3,"0")+".json"),canonicalJson(observation),{flag: "wx"});},stock=await installStockGauge({primaryHandoff: join(stage,author,"first/handoff"),peerHandoff: join(stage,"peer/first/handoff"),primary,peer,inputs,engine,record,environment: {CHROMIUM_PATH: process.env.CHROMIUM_PATH}});checkStockGaugeInstallation(stock,primary,peer);const result={schemaVersion: 1,scope: "stock-standalone-php-wasm-gauge-author",author,product,reference: zendGaugeReference,stage: pin,compiler: hash(primary),peerCompiler: hash(peer),stock};await writeFile(dest,canonicalJson(result),{flag: "wx"});console.log("Verified source-free standalone Gauge author "+hash(result));

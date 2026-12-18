/** @file Reauthenticate both producer generations, qualify every stock observation, and retain complete acceptance without granting neighboring PHP contracts. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackRoutes,callbackSuites,originalCallbackReferences,fetchStockCallbackOrigin,callbackProvenance,callbackIndependentSpec} from "./lib/stock-zend-callback-origin.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {callbackCompilerPins,checkStockCallbackSuite,stockCallbackScope} from "./lib/stock-zend-callback-evidence.mjs";
const [root,suite,destination,...extra]=process.argv.slice(2);assert.ok(callbackSuites.includes(suite)&&destination&&!extra.length);const pins=callbackCompilerPins(),read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},reference=originalCallbackReferences(),result={schemaVersion: 1,scope: stockCallbackScope,suite,reference: reference.verification.receipts[suite]};for(const mode of ["control","repair"])
{
	const expected=pins.provenance[mode],origin=await read(join(root,mode,"origin.json"));assert.equal(sha256(canonicalJson(origin)),expected.stage);const fresh=fetchStockCallbackOrigin(mode==="repair");assert.deepEqual(callbackProvenance(fresh),expected.provenance);if(mode==="control")
	{
		const independent=fetchCandidateTrialOrigin(callbackIndependentSpec,{run: reference.verification.run,job: reference.verification.job});assert.deepEqual(callbackProvenance(independent),expected.independent);
	}const routes={};for(const route of callbackRoutes)
	{
		const compiler=origin.records[suite][route],author=route==="ordinary-source"?"ordinary":"reviewed",execution=await read(join(root,[suite,author,mode].join("-")+".json"));assert.deepEqual(compiler,await read(join(root,mode,suite,route,"record.json")));routes[route]={compiler: sha256(canonicalJson(compiler)),execution};
	}result[mode]={...expected,routes};
}const keys=checkStockCallbackSuite(result,suite),raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified independently installed callback suite "+sha256(raw)+" ("+keys.length+" exact positions)");

/** @file Reauthenticate original/repaired scalar compiler provenance and independently reopen every cold handoff before accepting four fresh stock authors. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";
import {scalarSubtypeRoutes,scalarSubtypeControl,fetchScalarSubtypeOrigin,scalarSubtypeIndependent,scalarSubtypeIndependentSpec} from "./lib/stock-zend-subtype-origin.mjs";
import {reopenStockCallbackHandoff as reopenZendHandoff} from "./lib/stock-zend-callback-hosted.mjs";
import {scalarSubtypeEvidencePins,scalarSubtypeScope,checkStockScalarSubtype} from "./lib/stock-zend-subtype-evidence.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const pins=scalarSubtypeEvidencePins(),read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},result={schemaVersion: 1,scope: scalarSubtypeScope,reference: scalarSubtypeControl};for(const mode of ["control","repair"])
{
	const {records,...authority}=pins[mode],origin=await read(join(root,mode,"origin.json"));assert.equal(sha256(canonicalJson(origin)),authority.stage);assert.deepEqual(callbackProvenance(fetchScalarSubtypeOrigin(mode==="repair")),authority.provenance);if(mode==="control")assert.deepEqual(callbackProvenance(fetchCandidateTrialOrigin(scalarSubtypeIndependentSpec,scalarSubtypeIndependent)),authority.independent);const routes={};for(const route of scalarSubtypeRoutes)
	{
		const row=origin.records[route],dir=join(root,mode,route);assert.equal(sha256(canonicalJson(row)),records[route]);assert.deepEqual(row,await read(join(dir,"record.json")));for(const pass of ["first","second"])await reopenZendHandoff(join(dir,pass,"handoff"),row,pass,mode==="repair");const author=route==="ordinary-source"?"ordinary":"reviewed",execution=await read(join(root,author+"-"+mode+".json"));routes[route]={compiler: sha256(canonicalJson(row)),execution};
	}result[mode]={...authority,routes};
}const keys=checkStockScalarSubtype(result),raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified independently installed scalar Subtype receipt "+sha256(raw)+" ("+keys.length+" exact positions)");

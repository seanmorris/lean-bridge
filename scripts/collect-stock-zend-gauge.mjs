/** @file Reauthenticate both complete Gauge producers and all twelve real cold handoffs before accepting four independently installed stock applications. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendGaugeInputs,zendGaugeAuthors,zendGaugeReference} from "./lib/candidate-zend-gauge-inputs.mjs";
import {stockGaugeCompilerPackets,stockGaugeStagePins,stockGaugeScope,checkStockGauge} from "./lib/stock-zend-gauge-evidence.mjs";
import {fetchStockGaugeOrigin} from "./lib/stock-zend-gauge-origin.mjs";
import {inspectStockGaugeHandoff} from "./lib/stock-zend-gauge-packages.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";
import {readStockGaugeTrace} from "./lib/stock-zend-gauge-trace.mjs";
const [input,originalCheckout,repairedCheckout,destination,...extra]=process.argv.slice(2);assert.ok(input&&originalCheckout&&repairedCheckout&&destination&&!extra.length);const root=await realpath(input),dest=resolve(destination),checkouts={control: await realpath(originalCheckout),repair: await realpath(repairedCheckout)},packet=stockGaugeCompilerPackets(),hash=v=>sha256(canonicalJson(v)),read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},result={schemaVersion: 1,scope: stockGaugeScope,reference: zendGaugeReference};for(const mode of ["control","repair"])
{
	const {records,...authority}=packet[mode];assert.deepEqual(await read(join(root,mode,"origin.json")),packet[mode]);assert.deepEqual(callbackProvenance(fetchStockGaugeOrigin(mode==="repair")),authority.provenance);process.chdir(checkouts[mode]);const inputs=await zendGaugeInputs(checkouts[mode],authority.product),authors={};for(const route of zendGaugeAuthors)
	{
		const row=records[route],dir=join(root,mode,route);assert.deepEqual(await read(join(dir,"record.json")),row);for(const [i,pass]of ["first","second"].entries())
		{
			const opened=await inspectStockGaugeHandoff(join(dir,pass,"handoff"),route,inputs);assert.deepEqual(opened.release,row.release);assert.deepEqual({documents: opened.documents,receipt: opened.receipt,inventory: opened.inventory,packages: opened.packages},mode==="repair"?Object.fromEntries(["documents","receipt","inventory","packages"].map(k=>[k,row.builds[i].data[k]])):Object.fromEntries(["documents","receipt","inventory","packages"].map(k=>[k,row.original.cold[i][k]])));
		}if(route!=="peer")
		{
			const file=join(root,route+"-"+mode+".json"),execution=await read(file),trace=await readStockGaugeTrace(file+".parts",execution.stock);authors[route]={compiler: hash(row),peerCompiler: hash(records.peer),execution,trace};
		}
	}result[mode]={...authority,stage: stockGaugeStagePins[mode],authors};
}const keys=await checkStockGauge(result),raw=canonicalJson(result);await writeFile(dest,raw,{flag: "wx"});console.log("Verified independently installed standalone Gauge receipt "+sha256(raw)+" ("+keys.length+" exact positions)");

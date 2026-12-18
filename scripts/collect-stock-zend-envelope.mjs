/** @file Reauthenticate both compiler origins, reopen all eight cold handoffs and collect only genuine fresh installed Envelope observations. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendEnvelopeInputs} from "./lib/candidate-zend-envelope-inputs.mjs";
import {fetchStockEnvelopeOrigin,stockEnvelopeRoutes,stockEnvelopeReference} from "./lib/stock-zend-envelope-origin.mjs";
import {stockEnvelopeCompilerPacket,stockEnvelopeStagePins,stockEnvelopeScope,checkStockEnvelope} from "./lib/stock-zend-envelope-evidence.mjs";
import {inspectEnvelopeHandoff} from "./lib/stock-zend-envelope-packages.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";
const [input,originalCheckout,repairedCheckout,destination,...extra]=process.argv.slice(2);assert.ok(input&&originalCheckout&&repairedCheckout&&destination&&!extra.length);const root=await realpath(input),dest=resolve(destination),checkouts={control: await realpath(originalCheckout),repair: await realpath(repairedCheckout)},packet=stockEnvelopeCompilerPacket(),hash=v=>sha256(canonicalJson(v)),read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},result={schemaVersion: 1,scope: stockEnvelopeScope,reference: stockEnvelopeReference};for(const mode of ["control","repair"])
{
	const {records,...authority}=packet[mode],stage=await read(join(root,mode,"origin.json"));assert.deepEqual(stage,packet[mode]);assert.deepEqual(callbackProvenance(fetchStockEnvelopeOrigin(mode==="repair")),authority.provenance);process.chdir(checkouts[mode]);const inputs=await zendEnvelopeInputs(checkouts[mode],authority.product),routes={};for(const route of stockEnvelopeRoutes)
	{
		const row=records[route],dir=join(root,mode,route);assert.deepEqual(await read(join(dir,"record.json")),row);for(const [i,pass]of ["first","second"].entries())
		{
			const reopened=await inspectEnvelopeHandoff(join(dir,pass,"handoff"),route,inputs);assert.deepEqual({release: reopened.release,packages: reopened.packages,inspection: reopened.inspection},{release: row.release,packages: row.packages,inspection: row.inspection});assert.deepEqual(reopened.compiled,mode==="repair"?Object.fromEntries(["model","component","runtime","inventory","metadata"].map(k=>[k,row.builds[i].data[k]])):row.original.compiled[i]);
		}const execution=await read(join(root,(route==="ordinary-source"?"ordinary":"reviewed")+"-"+mode+".json"));routes[route]={compiler: hash(row),execution};
	}result[mode]={...authority,stage: stockEnvelopeStagePins[mode],routes};
}const keys=checkStockEnvelope(result),raw=canonicalJson(result);await writeFile(dest,raw,{flag: "wx"});console.log("Verified independently installed full Envelope receipt "+sha256(raw)+" ("+keys.length+" exact positions)");

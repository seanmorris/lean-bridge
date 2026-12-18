/** @file Reauthenticate both compiler origins, reopen all eight cold handoffs and collect only genuine fresh installed Ticket observations. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendTicketInputs} from "./lib/candidate-zend-ticket-inputs.mjs";
import {fetchStockTicketOrigin,stockTicketRoutes,stockTicketReference} from "./lib/stock-zend-ticket-origin.mjs";
import {stockTicketCompilerPacket,stockTicketStagePins,stockTicketScope,checkStockTicket} from "./lib/stock-zend-ticket-evidence.mjs";
import {inspectTicketHandoff} from "./lib/stock-zend-ticket-packages.mjs";
import {readStockTicketTrace} from "./lib/stock-zend-ticket-trace.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";
const [input,originalCheckout,repairedCheckout,destination,...extra]=process.argv.slice(2);assert.ok(input&&originalCheckout&&repairedCheckout&&destination&&!extra.length);const root=await realpath(input),dest=resolve(destination),checkouts={control: await realpath(originalCheckout),repair: await realpath(repairedCheckout)},packet=stockTicketCompilerPacket(),hash=v=>sha256(canonicalJson(v)),read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;},result={schemaVersion: 1,scope: stockTicketScope,reference: stockTicketReference};for(const mode of ["control","repair"])
{
	const {records,...authority}=packet[mode],stage=await read(join(root,mode,"origin.json"));assert.deepEqual(stage,packet[mode]);assert.deepEqual(callbackProvenance(fetchStockTicketOrigin(mode==="repair")),authority.provenance);process.chdir(checkouts[mode]);const inputs=await zendTicketInputs(checkouts[mode],authority.product),routes={};for(const route of stockTicketRoutes)
	{
		const row=records[route],dir=join(root,mode,route);assert.deepEqual(await read(join(dir,"record.json")),row);for(const [i,pass]of ["first","second"].entries())
		{
			const reopened=await inspectTicketHandoff(join(dir,pass,"handoff"),route,inputs);assert.deepEqual({release: reopened.release,packages: reopened.packages,inspection: reopened.inspection},{release: row.release,packages: row.packages,inspection: row.inspection});assert.deepEqual(reopened.compiled,mode==="repair"?Object.fromEntries(["model","component","runtime","inventory","metadata"].map(k=>[k,row.builds[i].data[k]])):row.original.compiled[i]);
		}const execution=await read(join(root,route+"-"+mode+".json")),trace=await readStockTicketTrace(join(root,route+"-"+mode+".json.parts"),execution.stock);routes[route]={compiler: hash(row),execution: {...execution,trace}};
	}result[mode]={...authority,stage: stockTicketStagePins[mode],routes};
}const keys=checkStockTicket(result),raw=canonicalJson(result);await writeFile(dest,raw,{flag: "wx"});console.log("Verified independently installed full Ticket receipt "+sha256(raw)+" ("+keys.length+" exact positions)");

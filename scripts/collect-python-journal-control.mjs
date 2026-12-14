/** @file Collect authenticated original Python IO wheels and independent stock pip executions on both required ABIs. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {nativeIoOrigin} from "./lib/candidate-native-io-origin.mjs";
import {pythonJournalAbis,pythonJournalOriginal,pythonJournalRoutes} from "./lib/python-journal-original.mjs";
import {repairedPythonJournalInputs} from "./lib/repaired-python-journal.mjs";
import {openStockPythonJournal} from "./lib/stock-python-journal.mjs";
import {checkPythonJournalControl,pythonJournalScope} from "./lib/python-journal-control.mjs";
const [checkout,root,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const inputs=await repairedPythonJournalInputs(await realpath(checkout),corpusCandidate),read=async p=>JSON.parse(await readFile(p)),origin=await read(join(root,"control/origin.json"));assert.deepEqual([origin.schemaVersion,origin.product,origin.source],[1,corpusCandidate,sha256(inputs.clients.original)]);const records={};
for(const route of pythonJournalRoutes)
{
	const abis={};for(const abi of pythonJournalAbis)
	{const dir=join(root,"control",abi,route),data=await read(join(dir,"data.json")),opened=await openStockPythonJournal(join(dir,"handoff"),data,abi,route);abis[abi]={original: pythonJournalOriginal(abi).routes.find(r=>r.route===route),data,opened};}records[route]={abis,stock: await read(join(root,"stock-"+route+"-control.json"))};
}
const result={schemaVersion: 1,scope: pythonJournalScope,product: corpusCandidate,verifier: nativeIoOrigin.verifier,sources: inputs.sources,provenance: {kind: "authenticated-historical-control",origins: origin.origins},records};checkPythonJournalControl(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified original stock Python Journal controls "+sha256(raw));

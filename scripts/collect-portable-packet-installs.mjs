/** @file Aggregate the actual per-application observations; do not infer untested hosts or routes. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson} from "../src/capsule/node.mjs";
import {portablePacketRoutes,portablePacketHosts} from "./lib/candidate-portable-packet-inputs.mjs";
import {originalPacketControl,checkPacketApplications,packetStockImage} from "./lib/repaired-packet-installs.mjs";
const [stage,suite,dir,dest,mode,producerOutput,...rest]=process.argv.slice(2);assert.ok(dest&&!rest.length&&["--control","--repair"].includes(mode));
assert.ok(!producerOutput||mode==="--repair"&&producerOutput!==dest);
const read=async path=>JSON.parse(await readFile(path)),rows=[];
for(const route of portablePacketRoutes)
{
	const d=join(stage,route),origin=await read(join(d,"origin.json")),receipt=await read(join(d,"handoff/package-set-receipt.json"));
	const applications=await Promise.all(Object.keys(portablePacketHosts).map(h=>read(join(dir,suite+"-"+route+"-"+h+".json"))));rows.push({route,origin,receipt,applications});
}
const result={schemaVersion: 1,suite,product: rows[0].origin.product,image: packetStockImage,routes: rows};
const old=originalPacketControl(await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-"+(suite==="recursive"?"recursive-field":"packet-fields")+".json",import.meta.url)),suite);
const producer=mode==="--repair"?await read(join(stage,"producer.json")):null;
checkPacketApplications(suite,result,old,producer);
if(producerOutput)await writeFile(producerOutput,canonicalJson(producer),{flag: "wx"});
await writeFile(dest,canonicalJson(result),{flag: "wx"});
console.log("Verified",suite,mode,"on two author routes, two Python floors, Ruby and Rust");

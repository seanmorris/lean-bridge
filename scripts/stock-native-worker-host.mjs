/** @file Compile and exercise one stock client in an offline guest containing only its two prepared SDK archives. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
import {moveWorkshopPair} from "./lib/successor-workshop-move.mjs";
import {workerPins} from "./lib/successor-native-worker-project.mjs";
import {workerOrders,workerOutput,workerSupport} from "./lib/successor-native-worker-sdk.mjs";
const [config,pin,callerPath,supportPath,...extra]=process.argv.slice(2);assert.ok(callerPath&&!extra.length);
const raw=await readFile(config);assert.equal(sha256(raw),pin);const {h,route,workshop,peer}=JSON.parse(raw);
assert.ok(Object.hasOwn(workerPins,h)&&["ordinary","reviewed"].includes(route));assert.equal(Boolean(supportPath),h==="c");
for(const [sdk,name] of [[workshop,"workshop"],[peer,"peer"]])
{
	assert.deepEqual([sdk.manifest.name,sdk.record.host,sdk.record.tree],[name,h,workerPins[h][name==="peer"?"peer":route]]);
	assert.equal(await deploymentFileHash(sdk.archivePath),sdk.record.archive.sha256);
}
const caller=await readFile(callerPath),support=supportPath?await readFile(supportPath):null;
assert.equal(sha256(caller),workerPins[h].caller);if(support)assert.equal(sha256(support),workerSupport);
const pairs=[];for(const order of workerOrders)pairs.push({route,...await moveWorkshopPair(workshop,peer,caller,order,{output: workerOutput(h),support})});
console.log(canonicalJson({pin,pairs}));

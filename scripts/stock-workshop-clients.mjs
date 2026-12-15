/** @file Run the unchanged downstream Box client with two installed host SDKs, without access to their Lean sources. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
import {workshopPins} from "./lib/successor-workshop-contract.mjs";
import {moveWorkshopPair} from "./lib/successor-workshop-move.mjs";
const [config,pin,source,...extra]=process.argv.slice(2);assert.ok(source&&!extra.length);
const raw=await readFile(config);assert.equal(sha256(raw),pin);
const {host,route,workshop,peer}=JSON.parse(raw),caller=await readFile(source);
assert.ok(["c","cpp"].includes(host)&&["ordinary","reviewed"].includes(route));assert.equal(sha256(caller),workshopPins[host].caller);
for(const [sdk,r,name] of [[workshop,route,"workshop"],[peer,"peer","peer"]])
{
	assert.deepEqual([sdk.record.host,sdk.record.route,sdk.manifest.name,sdk.caller],[host,r,name,workshopPins[host].caller]);
	assert.equal(await deploymentFileHash(sdk.archivePath),sdk.record.archive.sha256);
}
const pairs=[];for(const order of [["workshop","peer"],["peer","workshop"]])pairs.push({host,route,...await moveWorkshopPair(workshop,peer,caller,order)});
console.log(canonicalJson({pin,pairs}));

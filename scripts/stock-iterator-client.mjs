/** @file This bundled observer runs without the author checkout. Its only inputs are a reviewed SDK, public caller and (for WIT) wasm-tools. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {nativeDialsTrial} from "./lib/candidate-native-dials-trial.mjs";
import {dialsDeploymentTrial} from "./lib/candidate-wit-dials-consumer.mjs";
const dir="/tmp/inputs",handoff=join(dir,"handoff"),{target,route,ref,review,callerHash,wasmHash}=JSON.parse(await readFile(join(dir,"request.json")));
const caller=await readFile(join(dir,"caller"));assert.equal(sha256(caller),callerHash);
let observation;
if(target==="wit-wasi")
{
	const wasm=join(dir,"wasm-tools");assert.equal(sha256(await readFile(wasm)),wasmHash);
	observation=await dialsDeploymentTrial({handoff,route,ref,review,caller,wasm,occupy: true});
}else
{
	assert.ok(["c","cpp"].includes(target)&&wasmHash===null);observation=await nativeDialsTrial(handoff,ref,target,caller,true);
}
console.log(JSON.stringify(observation));

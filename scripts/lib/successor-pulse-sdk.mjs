/** @file Reconcile real Pulse calls with the author inputs, compiler records and libraries inside each installed SDK. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {deliveryPositions,inspectDeliverySdk} from "./successor-effect-sdk.mjs";
import {pulseBinding,pulseDocument,pulseReview} from "./successor-pulse-contract.mjs";

export const pulseTrees={c: {ordinary: "c8a71603c655ef959310228f51b7d098c0b0e4e368553028ac6b4fcb51a1b8db",reviewed: "0337dc306a9d509f41fb4881c2833f8283031b0f899e4c2f40eec7317960e191"},cpp: {ordinary: "fe89eae70a1251264ca9c452935630505f54f939f0adecd4afcbcf3b9221ced9",reviewed: "8f3e9bcbe8e4c720991d6baeace0791fad202114e23c0d550b4be7c40c3bbb49"}};
export const pulseCallers={c: "ac0e61bed8be139c15a4bcfe80bb9930dbdf128bc7de6b801e0414756a9bf36e",cpp: "f91af85a3d05026a4d8e76aed888654271e8314dc9a5b6b011191df61745d16d"};
export const pulseCmake={c: "74efdd1bb1043e0740546989c6d3c5d45fd09515f7d9796b03cfc386c001c88c",cpp: "bbd931a0be89f2ae4f44a26c44c4c39c4f6dd64363303f9213bb22ec76caa9d7"};
export const pulseOutput={c: "installed C tasks and demand-driven streams: ok\n",cpp: "installed C++20 tasks, coroutines and pull streams: ok\n"};
export const pulseSites=["async-iterator","cancellation","task"];
/**
 * Read the pinned downstream app and its real build project, never an executable supplied by the upload.
 *
 * @param host - C or C++.
 * @param read - Immutable Git source reader.
 */
export function pulseClient(host,read)
{
	assert.ok(Object.hasOwn(pulseTrees,host));const prefix="tests/fixtures/"+host+"-lean-tasks/";
	const caller=read(prefix+"consumer."+host),cmake=read(prefix+"CMakeLists.txt");assert.equal(sha256(caller),pulseCallers[host]);assert.equal(sha256(cmake),pulseCmake[host]);
	return {caller,project: {source: cmake.toString(),target: host==="c"?"installed-task":"consumer"}};
}
export const pulseSpec={module: "Pulse",suite: "pulse",kind: "task",fixture: "c-lean-tasks",lean: "ba309e3bc182abd9d6f63c0a6f39ebfd00c2b9b1070c2b7486cde5ae20f1e86c",trees: pulseTrees,callers: pulseCallers,cmake: pulseCmake,output: pulseOutput,client: pulseClient,sites: pulseSites,review: pulseReview,binding: pulseBinding,document: pulseDocument,pkgName: ()=>"pulse"};
/**
 * Validate only Pulse delivery positions.
 *
 * @param rows - Four independently rebuilt packages.
 * @param trials - Recorded downstream executions.
 */
export const pulsePositions=(rows,trials)=>deliveryPositions(pulseSpec,rows,trials);
/**
 * Replay the original Pulse SDK using its fixed contract.
 *
 * @param dir - Release handoff and compiler files.
 * @param host - C or C++.
 * @param route - Ordinary or reviewed.
 * @param blobs - Optional directory of first-pass archives.
 */
export const inspectPulseSdk=(dir,host,route,blobs)=>inspectDeliverySdk(pulseSpec,dir,host,route,blobs);

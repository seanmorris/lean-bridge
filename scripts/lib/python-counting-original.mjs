/** @file Authenticate Counting's own complete two-ABI synchronous iterator acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {namedCandidateUploads} from "./candidate-callback-upload-origin.mjs";
import {immediatePythonKeys} from "./candidate-python-immediate-cells.mjs";
import {immediatePythonLane as lane,immediateWheelUploads} from "./candidate-python-immediate-replay.mjs";
export const pythonCountingOriginalHash="3a973db4d8023548e0295bff227eaf7ed501fe973f8b6a7c5f3bb639de52609b";
export const pythonCountingAbis=["311","312"],pythonCountingRoutes=["ordinary","reviewed"];
/** Read the original full iterator acceptance, not a direct IO or foreign-language contract. */
export function pythonCountingOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/python-immediate.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),pythonCountingOriginalHash);assert.equal(raw.toString(),canonicalJson(r));immediatePythonKeys(r);return r;
}
/** Authenticate the original terminal job, all five original uploads and their actual ordered log. */
export function fetchPythonCountingOriginal()
{
	const old=pythonCountingOriginal(),origin=namedCandidateUploads(lane,immediateWheelUploads,k=>"Retain "+k+" CPython immediate iterator evidence");assert.deepEqual(origin.pins,old.hosted.uploads);assert.equal(sha256(origin.log),old.log);return {old,...origin};
}

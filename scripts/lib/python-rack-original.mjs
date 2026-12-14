/** @file Authenticate Python's own Rack/Box host-object field archive authority. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {namedCandidateUploads} from "./candidate-callback-upload-origin.mjs";
import {pythonHostFieldKeys} from "./candidate-python-host-field-cells.mjs";
import {immediateWheelUploads} from "./candidate-python-immediate-replay.mjs";
export const pythonRackOriginalHash="e531b18b975fe1f02c2cd66c765929cf28bd787e1d792c3bbd1673a2b1fd17f4";
export const pythonRackAbis=["311","312"],pythonRackRoutes=["ordinary","reviewed"];
export const pythonRackLane={tag: "python-host-fields",run: 48335329159,job: 148414678503,verifier: "7405154520987abac87a964714250cc0452f7785",workflow: "candidate-python-host-fields.yml",title: "Install Rack host-object fields twice on both CPython ABIs",setup: ["Check out the verifier","Check out the immutable Python producer","Verify immutable sources and prepare the producer"],execution: "Exercise both independent builds on CPython 3.11 and 3.12"};
/** Read the complete original Python field contract, not a foreign-language Pair or a direct host parameter. */
export function pythonRackOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/python-host-fields.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),pythonRackOriginalHash);assert.equal(raw.toString(),canonicalJson(r));pythonHostFieldKeys(r);return r;
}
/** Authenticate the terminal original job, all five uploads and their exact original log events. */
export function fetchPythonRackOriginal()
{
	const old=pythonRackOriginal(),origin=namedCandidateUploads(pythonRackLane,immediateWheelUploads,k=>"Retain "+k+" CPython host-record field evidence");assert.deepEqual(origin.pins,old.hosted.uploads);assert.equal(sha256(origin.log),old.log);return {old,...origin};
}

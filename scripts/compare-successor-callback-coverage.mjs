/** @file Join the frozen gate's open deployment IDs to the new archive witnesses without transferring unrelated credit. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackMovePins} from "./lib/candidate-callback-sdk-verdict.mjs";
import {callbackRun} from "./lib/successor-callback-runs.mjs";

const [input,output,mode,...extra]=process.argv.slice(2);assert.ok(output && !extra.length,"Expected authenticated hosted receipt directory and new output file");
const {runId,product,verifier}=callbackRun(mode);
const cwd=fileURLToPath(new URL("..",import.meta.url)),args=["scripts/candidate-release-gaps.mjs"];
const opts={cwd,maxBuffer: 64<<20,encoding: "utf8"},baseline=spawnSync(process.execPath,[...args,"--check"],opts);
assert.ifError(baseline.error);assert.equal(baseline.status,2,baseline.stderr);
const frozen=JSON.parse(baseline.stdout);
assert.deepEqual([frozen.candidate,frozen.status],["226b7fe8db2bfef130b0587bcfabd9b218e1f759","blocked"]);
const open=new Set([...frozen.cells.missingDefaultRelocationWitness,...frozen.cells.unreviewedSystemWitness]);
const rows=execFileSync(process.execPath,[...args,"--rows"],opts).trim().split("\n").map(s=>JSON.parse(s));
const scopes={},witnessed=new Set(),attributed=new Set(),uploads=new Set();
for(const suite of Object.keys(callbackMovePins))
{
	const raw=await readFile(join(input,suite+"-hosted.json")),r=JSON.parse(raw);
	assert.deepEqual([r.suite,r.product,r.verifier,r.hosted.run],[suite,product,verifier,runId]);
	assert.ok(!uploads.has(r.hosted.upload));uploads.add(r.hosted.upload);
	const positions=new Set(r.observedPositions);assert.equal(positions.size,r.observedPositions.length);
	const ids=rows.filter(x=>open.has(x.id) && x.candidateSlices.some(s=>s.evidence==="c-family-"+suite)).map(x=>x.id).sort();
	assert.equal(ids.length,frozen.localNativeCallbackDeployment.groups[suite]);
	for(const id of ids)
	{
		assert.ok(positions.has(id),suite+" did not witness "+id);attributed.add(id);
	}
	const matches=r.observedPositions.filter(id=>open.has(id));for(const id of matches)witnessed.add(id);
	scopes[suite]={receipt: sha256(raw),attributed: ids,matchingOpenDeploymentIds: matches.length};
}
assert.equal(attributed.size,frozen.localNativeCallbackDeployment.distinctPositions);
const summary={
	baseline: frozen.candidate
	, successor: product
	, run: runId,frozenUnresolved: frozen.unresolved
	, attributedDeploymentIds: attributed.size
	, matchingOpenDeploymentIds: witnessed.size
	, scopes
};
await writeFile(resolve(output),canonicalJson(summary),{flag: "wx"});
console.log(attributed.size+" previously attributed positions; "+witnessed.size+" matching open deployment positions in total");

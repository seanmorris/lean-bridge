/** @file Join only independently authenticated WIT positions to the matching frozen deployment gaps. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {witQualification,witReference} from "./lib/successor-wit-fixtures.mjs";

const [input,output,mode,...more]=process.argv.slice(2);assert.ok(output && !more.length,"Expected independently checked receipts directory, new summary path and optional --unified");
const {product: witProduct,verifier,runId}=witQualification(mode);
const cwd=fileURLToPath(new URL("..",import.meta.url)),opts={cwd,maxBuffer: 64<<20,encoding: "utf8"},args=["scripts/candidate-release-gaps.mjs"];
const preflight=spawnSync(process.execPath,[...args,"--check"],opts);assert.ifError(preflight.error);assert.equal(preflight.status,2,preflight.stderr);
const gate=JSON.parse(preflight.stdout),baseline="226b7fe8db2bfef130b0587bcfabd9b218e1f759";
assert.deepEqual([gate.candidate,gate.status],[baseline,"blocked"]);
const open=new Set([...gate.cells.missingDefaultRelocationWitness,...gate.cells.unreviewedSystemWitness]);
const rows=execFileSync(process.execPath,[...args,"--rows"],opts).trim().split("\n").map(s=>JSON.parse(s));
const scopes={},all=new Set(),also=new Set(),uploads=new Set();
for(const suite of ["wit-callables","wit-structured-callables","wit-compounds","wit-collections"])
{
	const ref=await witReference(suite),raw=await readFile(join(input,suite+"-hosted.json")),r=JSON.parse(raw);
	assert.deepEqual([r.product,r.verifier,r.hosted.run,r.suite],[witProduct,verifier,runId,suite]);
	assert.ok(!uploads.has(r.hosted.upload));uploads.add(r.hosted.upload);
	const witnessed=new Set(r.observedPositions);assert.equal(witnessed.size,r.observedPositions.length);
	const attributed=rows.filter(row=>open.has(row.id) && row.candidateSlices.some(s=>s.evidence===ref.id)).map(row=>row.id).sort();
	assert.ok(attributed.length);
	for(const id of attributed)
	{
		assert.ok(witnessed.has(id),"No original caller witness for "+id);all.add(id);
	}
	for(const id of witnessed)if(open.has(id))also.add(id);
	scopes[suite]={receipt: sha256(raw),attributed,observed: witnessed.size};
}
await writeFile(resolve(output),canonicalJson({baseline,successor: witProduct,run: runId,frozenUnresolved: gate.unresolved,scopes,attributedDeploymentIds: all.size,matchingOpenDeploymentIds: also.size}),{flag: "wx"});
console.log(all.size+" attributed frozen deployment IDs; "+also.size+" observed open positions in total (successor only)");

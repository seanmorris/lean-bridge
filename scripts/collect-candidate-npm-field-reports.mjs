/** @file Retain the small original browser/Node reports from both passes without copying the npm archives. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { callbackSubtypeHostedDigest } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { corpusCandidate,fieldPackages } from "./lib/candidate-npm-corpus.mjs";

const [root,out,...rest]=process.argv.slice(2); assert.ok(root && out && !rest.length);
const base=JSON.parse(await readFile(join(root,"acceptance.json"))), zip=join(root,"artifact.zip");
assert.equal(base.candidate,corpusCandidate); assert.equal(base.scope,"npm-collection-fields");
assert.equal(base.hosted.runId,48003335612); assert.equal(base.hosted.artifact.sha256,await callbackSubtypeHostedDigest(zip));
const reports={};
for(const pkg of Object.keys(fieldPackages)) for(const pass of ["first","second"])
{
	const raw=execFileSync("unzip",["-p",zip,pkg+"/"+pass+"/npm/report.json"],{maxBuffer: 4<<20});
	const key=sha256(raw); assert.equal(base.originals[pkg][pass].report,key);
	const obj=JSON.parse(raw); assert.equal(canonicalJson(obj),raw.toString()); reports[key]=obj;
}
const raw=canonicalJson(reports); await writeFile(out,raw,{flag: "wx"}); console.log("Preserved original field caller reports: "+sha256(raw));

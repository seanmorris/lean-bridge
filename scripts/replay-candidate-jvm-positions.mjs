/** @file Map authenticated installed Maven fixtures onto argument, result, field and callback positions. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { canonicalizeJsonValue } from "../src/binding-ir/canonical.mjs";
import { callbackSubtypeHostedDigest } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { jvmPositionFacts } from "./lib/candidate-jvm-positions.mjs";

const [receipt,zip,candidate,out,...extra] = process.argv.slice(2); assert.ok(out && !extra.length);
const bytes = await readFile(receipt), base = JSON.parse(bytes), cwd = await realpath(candidate);
const structured=base.scope==="direct-jvm-structured";
assert.equal(base.candidate,corpusCandidate); if(!structured) assert.equal(base.scope,"partial-jvm-callables-compounds");
assert.equal(base.hosted.runId,structured ? 48004411333 : 48000637237); assert.equal(base.hosted.artifact.sha256,await callbackSubtypeHostedDigest(zip));
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),corpusCandidate);
assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd,encoding: "utf8"}),"");
const results = {};
for(const [fixture,helper,key] of structured ? [["structured-callables","structured-callable","jvmStructuredCallableConsumer"]] : [["callables","callable","jvmCallableConsumer"],["compounds","compound","jvmCompoundConsumer"]])
{
	const m = await import(pathToFileURL(join(cwd,"tests/helpers/jvm-"+helper+"-fixture.mjs")));
	const get = m[key];
	const routes = []; let facts;
	for(const r of base.results[fixture])
	{
		for(const pass of ["first","second"])
		{
			const model = JSON.parse(execFileSync("unzip",["-p",zip,fixture+"/"+pass+"/"+r.path+"/model.json"],{maxBuffer: 12<<20}));
			assert.equal(sha256(canonicalJson(model)),r.model); assert.equal(model.bindingIrSha256,r.bindingIr);
			assert.equal(sha256(canonicalizeJsonValue(model.bindingIr)),r.bindingIr);
			for(const c of r.callers)
			{
				let src=get(c.profile); if(!structured && c.profile==="kotlin") src=src.replace("fun main() {","fun main() {\n    checkKotlinMetadata()");
				assert.equal(sha256(src),c.source); const f=jvmPositionFacts(fixture,model.bindingIr,src,c.profile);
				if(facts) assert.deepEqual(f,facts); else facts=f;
			}
		}
		routes.push({path: r.path,bindingIr: r.bindingIr,model: r.model,receipt: r.receipt,callers: r.callers.map(c=>c.source)});
	}
	results[fixture]={facts,routes};
}
const raw=canonicalJson({schemaVersion: 1,scope: structured ? "jvm-structured-positions" : "jvm-direct-positions",candidate: corpusCandidate,base: sha256(bytes),results});
await writeFile(out,raw,{flag: "wx"}); console.log("Verified Maven positions: "+sha256(raw));

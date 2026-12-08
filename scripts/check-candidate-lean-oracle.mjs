/** @file Independently recompute both release oracle answer sets with Lean, without building a downstream package. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { nativeOracleAnswers } from "./lib/candidate-component-oracle.mjs";

const [checkout,toolchain,...extra]=process.argv.slice(2);
assert.ok(checkout && toolchain && !extra.length,"Expected the clean candidate checkout and the installed Lean prefix");
const cwd=await realpath(checkout),prefix=await realpath(toolchain);
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim(),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no"),"");
assert.equal(git("rev-parse","HEAD"),corpusCandidate); clean();
const version=execFileSync(join(prefix,"bin/lean"),["--version"],{encoding: "utf8"}).trim();
assert.ok(version.includes("Lean (version 4.32.2,") && version.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c"));
const cross=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/oracle-answers.json",import.meta.url)));
assert.equal(cross.candidate,corpusCandidate);
const fromCandidate=p=>import(pathToFileURL(join(cwd,p)).href);
const {prepareCorpusSources,leanCorpusOracle}=await fromCandidate("tests/helpers/type-corpus-source.mjs");
const {corpusLibraries}=await fromCandidate("tests/fixtures/type-corpus/cases.mjs");
for(const l of corpusLibraries)
{
	const cleanup=[]; try
	{
		const context=await prepareCorpusSources({after: f=>cleanup.push(f)},l,l.operations.map(name=>l.module+"."+name),{});
		const r=await leanCorpusOracle(context,l,prefix); assert.equal(r.version,version);
		assert.deepEqual(r.result,cross.answers[l.id]); assert.equal(sha256(canonicalJson(r.result)),nativeOracleAnswers[l.id]);
		assert.equal(r.resultSha256,nativeOracleAnswers[l.id]);
		console.log(l.id,Object.keys(r.result).length,"Lean answers matched",r.resultSha256);
	}
	finally
	{ for(const f of cleanup.reverse()) await f(); }
}
clean();

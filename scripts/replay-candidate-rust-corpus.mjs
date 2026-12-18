/** @file Authenticate Cargo archives, source-free public Rust callers and their locked dependency closures. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { replayPackageSuites } from "./lib/candidate-package-suites.mjs";
import { checkRustBuild,rustFixtures } from "./lib/candidate-rust-corpus.mjs";
import { rustPositionFacts } from "./lib/candidate-rust-positions.mjs";

const [verifier,id,output,zip,...rest]=process.argv.slice(2); assert.ok(output && !rest.length);
const file=p=>execFileSync("git",["show",corpusCandidate+":"+p],{encoding: "utf8"});
const fixturePath=f=>"tests/fixtures/"+({callables: "callable","structured-callables": "structured-callable",compounds: "compound"}[f])+"-consumers/";
const sources=Object.fromEntries(Object.keys(rustFixtures).map(f=>[f,file(fixturePath(f)+"rust.rs")]));
const section=file("docs/consume/rust.md").split("### Structured callback values\n")[1].split("\n### ")[0];
const example=section.match(/```rust\n([^]*?)```/u)[1]; assert.ok(example.includes("fn main() -> Result<(), Error>"));
const {root,extracted,hostedRun}=await openCorpusUpload("rust-corpus",verifier,id,output,zip);
try
{
	const log=corpusApi("jobs/"+hostedRun.job.id+"/logs"), lines=log.toString();
	assert.ok(lines.includes("Lean (version 4.32.2") && lines.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c"));
	assert.ok(lines.includes("rustc 1.90.0 (1159e78c4 2025-09-14)"));
	const cargo=lines.match(/\bcargo 1\.90\.0 \([a-f0-9]+ [0-9-]+\)/u)?.[0]; assert.ok(cargo);
	const tool=name=>{
		const hits=[...lines.matchAll(new RegExp("Z ([a-f0-9]{64})  /[^\\r\\n]+/candidate/\\.toolchains/rust-1\\.90\\.0/bin/"+name+"\\r?$","gmu"))];
		assert.equal(hits.length,1,name); return hits[0][1];
	};
	const compiler={cargo,rustcSha256: tool("rustc"),cargoSha256: tool("cargo")};
	const {results,scopes,originals}=await replayPackageSuites({
		root: extracted.root,fixtures: rustFixtures,profile: "rust"
		, checkBuild: checkRustBuild,positionFacts: rustPositionFacts,file,sources
		, inspect: (fixture,row)=>{
			assert.equal(row.facts.faultSourceSha256,sha256(file(fixturePath(fixture)+"rust-faults.rs")));
			if(fixture==="structured-callables") assert.equal(row.facts.documentedSourceSha256,sha256(example));
		}
	});
	const compared={candidate: corpusCandidate,verifier,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(compared));
	const raw=canonicalJson({schemaVersion: 1,scope: "direct-cargo-corpus",...compared,hosted: hostedRun,scopes,originals,compiler,logSha256: sha256(log)});
	await writeFile(join(root,"job.log"),log,{flag: "wx"}); await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Authenticated Cargo package and caller positions: "+sha256(raw));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }

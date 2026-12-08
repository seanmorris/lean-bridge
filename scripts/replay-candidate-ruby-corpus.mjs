/** @file Authenticate the original Ruby suites and identify only positions that their installed callers exercised. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { replayPackageSuites } from "./lib/candidate-package-suites.mjs";
import { checkRubyBuild,rubyFixtures } from "./lib/candidate-ruby-corpus.mjs";
import { rubyPositionFacts } from "./lib/candidate-ruby-positions.mjs";

const [verifier,id,output,zip,...rest]=process.argv.slice(2); assert.ok(output && !rest.length);
const file=p=>execFileSync("git",["show",corpusCandidate+":"+p],{encoding: "utf8"});
const fixturePath=f=>"tests/fixtures/"+({callables: "callable","structured-callables": "structured-callable",compounds: "compound"}[f])+"-consumers/";
const sources=Object.fromEntries(Object.keys(rubyFixtures).map(f=>[f,file(fixturePath(f)+"ruby.rb")]));
const values=file(fixturePath("structured-callables")+"ruby-values.rb");
const guide=file("docs/consume/ruby.md"), example=guide.match(/### Structured callback values\n[^]*?```ruby\n([^]*?)\n```/u)?.[1];
assert.ok(example?.includes('require "lean_bridge/structured"'));
const {root,extracted,hostedRun}=await openCorpusUpload("ruby-corpus",verifier,id,output,zip);
try
{
	const log=corpusApi("jobs/"+hostedRun.job.id+"/logs"),lines=log.toString();
	assert.ok(lines.includes("Lean (version 4.32.2") && lines.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c"));
	const version="ruby 3.3.12 (2026-07-16 revision 0581089df9) [x86_64-linux]";
	assert.ok(lines.split(/\r?\n/u).some(s=>s.endsWith("Z "+version)));
	const tool=name=>{
		const hits=[...lines.matchAll(new RegExp("Z ([0-9a-f]{64})  (/[^\\r\\n]+/bin/"+name+")\\r?$","gmu"))];
		assert.equal(hits.length,1,name); return {sha256: hits[0][1],path: hits[0][2]};
	};
	const ruby={version,interpreter: tool("ruby"),gems: tool("gem")};
	const {results,scopes,originals}=await replayPackageSuites({
		root: extracted.root, fixtures: rubyFixtures, profile: "ruby"
		, checkBuild: checkRubyBuild, file, sources
		, positionFacts: (f,ir,source)=>rubyPositionFacts(f,ir,source,values)
		, inspect: (fixture,row)=>{
			const facts=row.facts;
			assert.equal(facts.interpreter??facts.relocation.interpreterSha256,ruby.interpreter.sha256);
			if(fixture==="compounds") assert.equal(facts.probe,sha256(file(fixturePath(fixture)+"ruby-faults.rb")));
			if(fixture==="structured-callables")
			{
				for(const f of ["ruby.rb","ruby-faults.rb","ruby-values.rb"]) assert.equal(facts.sourceHashes[f],sha256(file(fixturePath(fixture)+f)));
				assert.equal(facts.documentation.sourceSha256,sha256(example));
			}
		}
	});
	const comparison={candidate: corpusCandidate,verifier,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(comparison));
	const compact=canonicalJson({schemaVersion: 1,scope: "direct-rubygems-corpus",...comparison,hosted: hostedRun,scopes,originals,ruby,logSha256: sha256(log)});
	await writeFile(join(root,"job.log"),log,{flag: "wx"}); await writeFile(join(root,"acceptance.json"),compact,{flag: "wx"});
	console.log("Authenticated installed Ruby package and caller positions: "+sha256(compact));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }

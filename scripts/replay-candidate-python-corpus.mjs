/** @file Authenticate the original Python suites and identify only positions that their installed callers exercised. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { replayPackageSuites } from "./lib/candidate-package-suites.mjs";
import { checkPythonBuild,pythonFixtures } from "./lib/candidate-python-corpus.mjs";
import { pythonPositionFacts } from "./lib/candidate-python-positions.mjs";

const [verifier,id,output,zip,...rest]=process.argv.slice(2); assert.ok(output && !rest.length);
const file=p=>execFileSync("git",["show",corpusCandidate+":"+p],{encoding: "utf8"});
const fixturePath=f=>"tests/fixtures/"+({callables: "callable","structured-callables": "structured-callable",compounds: "compound"}[f])+"-consumers/";
const sources=Object.fromEntries(Object.keys(pythonFixtures).map(f=>[f,file(fixturePath(f)+"python.py")]));
const values=file(fixturePath("structured-callables")+"python-values.py");
const guide=file("docs/consume/python.md"), example=guide.match(/### Structured callback values\n[^]*?```python\n([^]*?)\n```/u)?.[1];
assert.ok(example?.includes('from lean_structured import'));
const {root,extracted,hostedRun}=await openCorpusUpload("python-corpus",verifier,id,output,zip);
try
{
	const log=corpusApi("jobs/"+hostedRun.job.id+"/logs"),lines=log.toString();
	assert.ok(lines.includes("Lean (version 4.32.2") && lines.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c"));
	const versions=["3.11.18","3.12.16"];
	const python=versions.map(version=>{
		const entries=lines.split(/\r?\n/u).map(s=>s.match(/Z ([0-9a-f]{64}) {2}(\/[^\r\n ]+)$/u)).filter(m=>m && m[2].includes("/Python/"+version+"/"));
		assert.equal(entries.length,1,version); assert.ok(lines.split(/\r?\n/u).some(s=>s.endsWith("Z Python "+version)));
		return {version,path: entries[0][2],sha256: entries[0][1]};
	});
	assert.notEqual(python[0].sha256,python[1].sha256);
	const relocations={};
	const {results,scopes,originals}=await replayPackageSuites({
		root: extracted.root, fixtures: pythonFixtures, profile: "python"
		, checkBuild: checkPythonBuild, file, sources
		, positionFacts: (f,ir,source)=>pythonPositionFacts(f,ir,source,values)
		, inspect: async (fixture,row,dir)=>{
			const facts=row.facts; assert.deepEqual(facts.floors.map(f=>f.version),versions);
			if(fixture==="structured-callables")
			{
				for(const floor of facts.floors)
				{
					for(const f of ["python.py","python-faults.py","python-values.py","python-typed.py"]) assert.equal(floor.sources[f],sha256(file(fixturePath(fixture)+f)));
					assert.equal(floor.documentation.sourceSha256,sha256(example));
				}
			}
			else
			{
				for(const [i,f] of facts.floors.entries()) assert.equal(f.interpreter,python[i].sha256);
				const raw=await readFile(join(dir,"two-floor-callers.json"));
				// Keep both pass-specific closure witnesses. Venv baselines include local paths.
				assert.equal(JSON.parse(raw).archive,row.archive.sha256);
				relocations[fixture+"/"+dir.split("/").slice(-2).join("/")]=sha256(raw);
			}
		}
	});
	const comparison={candidate: corpusCandidate,verifier,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(comparison));
	const compact=canonicalJson({schemaVersion: 1,scope: "direct-pypi-corpus",...comparison,hosted: hostedRun,scopes,originals,relocations,python,logSha256: sha256(log)});
	await writeFile(join(root,"job.log"),log,{flag: "wx"}); await writeFile(join(root,"acceptance.json"),compact,{flag: "wx"});
	console.log("Authenticated installed Python package and caller positions: "+sha256(compact));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }

/** @file Authenticate NuGet uploads and bind each package to its compiler, original C# source and observed positions. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { sha256,canonicalJson } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { nugetFixtures,checkNugetBuild } from "./lib/candidate-nuget-corpus.mjs";
import { dotnetPositionFacts } from "./lib/candidate-nuget-positions.mjs";

const [verifier,id,checkout,dest,zip,...rest]=process.argv.slice(2); assert.ok(dest && !rest.length);
const cwd=await realpath(checkout), git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"});
assert.equal(git("rev-parse","HEAD").trim(),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const file=p=>git("show",corpusCandidate+":"+p);
const {dotnetCallableConsumer}=await import(pathToFileURL(join(cwd,"tests/helpers/dotnet-callable-fixture.mjs")));
const sources={callables: dotnetCallableConsumer(),"structured-callables": file("tests/fixtures/structured-callable-consumers/dotnet.cs"),compounds: file("tests/fixtures/compound-consumers/dotnet.cs")};
const guide=file("docs/consume/dotnet.md").split("### Structured callback values\n")[1].split("\n### ")[0];
const example=guide.match(/```csharp\n([^]*?)\n```/u)[1]+"\n";
assert.equal(sha256(example),"73041c96d6161316440f0f5a2a6417cb203b7a8e8e82a4e41dc3b50f6c9472ce");
const {root,extracted,hostedRun}=await openCorpusUpload("dotnet-corpus",verifier,id,dest,zip);
try
{
	const log=corpusApi("jobs/"+hostedRun.job.id+"/logs"), lines=log.toString();
	assert.ok(lines.includes("Lean (version 4.32.2") && lines.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c"));
	const results={}, scopes={}, originals={};
	for(const fixture of Object.keys(nugetFixtures))
	{
		const first=join(extracted.root,fixture,"first");
		const test=sha256(file("tests/dotnet-"+fixture+".test.mjs"));
		originals[fixture]={};
		for(const pass of ["first","second"])
		{
			const dir=join(extracted.root,fixture,pass), shared=pass==="first" ? undefined : first;
			const rows=await checkNugetBuild(dir,fixture,shared);
			assert.equal(await readFile(join(dir,"test.sha256"),"utf8"),test+"\n");
			originals[fixture][pass]={test,tap: sha256(await readFile(join(dir,"run.tap"))),report: sha256(await readFile(join(dir,"report.json")))};
			if(!shared) results[fixture]=rows; else assert.deepEqual(rows,results[fixture]);
			for(const row of rows)
			{
				if(shared) await assert.rejects(access(join(dir,row.path,"handoff",row.archive.path)),{code: "ENOENT"});
				assert.ok(lines.includes(row.facts.sdk) && lines.includes(row.facts.runtime));
				assert.equal(sha256(sources[fixture]),row.facts.caller);
				if(fixture==="structured-callables")
				{
					assert.equal(sha256(file("tests/fixtures/structured-callable-consumers/dotnet-values.cs")),row.facts.values);
					assert.equal(sha256(example),row.facts.example);
				}
				const model=JSON.parse(await readFile(join(dir,row.path,"model.json")));
				const facts=dotnetPositionFacts(fixture,model.bindingIr,sources[fixture]);
				if(scopes[fixture]) assert.deepEqual(facts,scopes[fixture]); else scopes[fixture]=facts;
			}
		}
	}
	const compared={candidate: corpusCandidate,verifier,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(compared));
	const raw=canonicalJson({schemaVersion: 1,scope: "direct-nuget-corpus",...compared,hosted: hostedRun,scopes,originals,logSha256: sha256(log)});
	await writeFile(join(root,"job.log"),log,{flag: "wx"}); await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Authenticated NuGet package and caller positions: "+sha256(raw));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }

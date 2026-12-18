/** @file Validate NuGet evidence boundaries and load the unmodified candidate tests without compiling Lean. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { nugetCallerFacts,nugetFixtures } from "../../scripts/lib/candidate-nuget-corpus.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import { dotnetPositionFacts } from "../../scripts/lib/candidate-nuget-positions.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { compoundReviewedIr } from "./compound-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { dotnetCallableConsumer,dotnetCallableSignatures } from "./dotnet-callable-fixture.mjs";

const original=path=>execFileSync("git",["show",corpusCandidate+":"+path]);
test("C# positional mapping distinguishes field, direct and callable slots and fails on a changed call",()=>{
	for(const [fixture,ir,source,count] of [
		["callables",callableReviewedIr(dotnetCallableSignatures),dotnetCallableConsumer(),75]
		, ["structured-callables",structuredCallableReviewedIr(),original("tests/fixtures/structured-callable-consumers/dotnet.cs").toString(),30]
		, ["compounds",compoundReviewedIr(),original("tests/fixtures/compound-consumers/dotnet.cs").toString(),10]
	]) {
		const facts=dotnetPositionFacts(fixture,ir,source);
		assert.equal(facts.reduce((n,f)=>n+f.positions.length,0),count);
		assert.throws(()=>dotnetPositionFacts(fixture,ir,source.replaceAll("Api.","Mock.")));
		const wrong=structuredClone(ir); wrong.declarations=[];
		assert.throws(()=>dotnetPositionFacts(fixture,wrong,source));
	}
});
test("NuGet acceptance cannot substitute a compiled assembly, SDK run or missing rejection",()=>{
	const history=JSON.parse(original("docs/evidence/dotnet-structured-callables-20260924.json"));
	const examples={callables: history.primitiveReports,compounds: JSON.parse(original("docs/evidence/dotnet-compounds-20260920.json")).runs,"structured-callables": history.reports};
	for(const [fixture,reports] of Object.entries(examples)) for(const row of reports)
	{
		const install=row.installation??row.installed, types=install.publicTypes??install;
		const inner=install.installedReceiptSha256??install.packageReceiptSha256, assembly=types.assemblySha256;
		assert.ok(nugetCallerFacts(fixture,row,inner,assembly).checks>10000);
		assert.throws(()=>nugetCallerFacts(fixture,row,inner,"0".repeat(64)));
		assert.throws(()=>nugetCallerFacts(fixture,row,"0".repeat(64),assembly));
		for(const edit of [i=>{i.sourceFreeExecutions=1;},i=>{(i.publicTypes??i).rejected.pop();},i=>{i.onlyPreparedDependency=false;}])
		{
			const wrong=structuredClone(row); edit(wrong.installation??wrong.installed); assert.throws(()=>nugetCallerFacts(fixture,wrong,inner,assembly));
		}
	}
});

test("all three original NuGet tests load byte-for-byte through the handoff observer",async t=>{
	for(const [name,[flag,,,title]] of Object.entries(nugetFixtures))
	{
		const tmp=await mkdtemp(join(tmpdir(),"lb-nuget-observer-")); t.after(()=>rm(tmp,{recursive: true,force: true}));
		const relative="dotnet-"+name+".test.mjs", staged=await stageObservedPackageTest(resolve("."),relative,tmp,join(tmp,"evidence"));
		assert.deepEqual(await readFile(staged),original("tests/"+relative));
		const env={...process.env,["LEAN_BRIDGE_DOTNET_"+flag+"_TEST"]: ""}; delete env.NODE_TEST_CONTEXT;
		const tap=execFileSync(process.execPath,["--test","--test-reporter=tap",staged],{env,encoding: "utf8"});
		assert.ok(tap.includes(title+" # SKIP")); assert.match(tap,/# pass 0\n/u);
	}
	const guide=original("docs/consume/dotnet.md").toString(), section=guide.split("### Structured callback values\n")[1].split("\n### ")[0];
	const source=section.match(/```csharp\n([^]*?)\n```/u)[1]+"\n";
	assert.equal(sha256(source),"73041c96d6161316440f0f5a2a6417cb203b7a8e8e82a4e41dc3b50f6c9472ce");
});

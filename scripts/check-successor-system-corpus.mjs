/** @file Authenticate and replay the original installed NuGet or Cargo suites without rebuilding their packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkNugetBuild,nugetFixtures} from "./lib/candidate-nuget-corpus.mjs";
import {dotnetPositionFacts} from "./lib/candidate-nuget-positions.mjs";
import {replayPackageSuites} from "./lib/candidate-package-suites.mjs";
import {checkRustBuild,rustFixtures} from "./lib/candidate-rust-corpus.mjs";
import {rustPositionFacts} from "./lib/candidate-rust-positions.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {systemCorpusClaims,systemLanes} from "./lib/successor-system-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [profile,checkout,output,saved,...rest]=process.argv.slice(2);
assert.ok(Object.hasOwn(systemLanes,profile)&&output&&!rest.length);
const preflightRepair=output==="--check-repaired-inputs";
if(preflightRepair)assert.equal(profile,"dotnet");
const cwd=await realpath(checkout),lane=systemLanes[profile],product=preflightRepair?workshopPackageProduct:lane.artifactProduct,clr=profile==="dotnet";
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"});
const clean=()=>{assert.equal(git("rev-parse","HEAD").trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
const file=p=>git("show",product+":"+p),sources={},inputs={},fixtures=clr?nugetFixtures:rustFixtures;
const guide=file("docs/consume/"+profile+".md").split("### Structured callback values\n");assert.equal(guide.length,2);
const section=guide[1].split("\n### ")[0],examples=[...section.matchAll(clr?/^```csharp\n([^]*?)^```$/gmu:/^```rust\n([^]*?)^```$/gmu)];assert.equal(examples.length,1);
for(const f of Object.keys(fixtures))
{
	const dir="tests/fixtures/"+({callables: "callable",compounds: "compound","structured-callables": "structured-callable"}[f])+"-consumers/";
	if(clr&&f==="callables")
	{
		const helper="tests/helpers/dotnet-callable-fixture.mjs";
		assert.equal(await readFile(join(cwd,helper),"utf8"),file(helper));
		const {dotnetCallableConsumer}=await import(pathToFileURL(join(cwd,helper)));sources[f]=dotnetCallableConsumer();
	}
	else sources[f]=file(dir+(clr?"dotnet.cs":"rust.rs"));
	const s=inputs[f]={caller: sha256(sources[f]),test: sha256(file("tests/"+profile+"-"+f+".test.mjs"))};
	if(!clr)s.fault=sha256(file(dir+"rust-faults.rs"));
	if(f==="structured-callables")
	{
		s.example=sha256(examples[0][1]);if(clr)s.values=sha256(file(dir+"dotnet-values.cs"));
	}
}
if(output==="--check-inputs"||preflightRepair)
{assert.ok(!saved);console.log(canonicalJson(inputs));}
else
{
	const {a,events,log}=singleSuccessorUpload(lane);
	const found=s=>assert.ok(events.some(e=>e.includes(s)),"Missing job output: "+s);
	found("Lean (version 4.32.2");found("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c");found("glibc 2.39");
	if(clr)
	{found("8.0.424");found("Microsoft.NETCore.App 8.0.30");}
	else
	{
		found("installing component 'rustc'");found("installing component 'cargo'");found("rustc 1.90.0 (1159e78c4 2025-09-14)");found("cargo 1.90.0 (840b83a10 2025-07-30)");
		assert.ok(file("scripts/bootstrap-rust-ci.sh").includes("= bff8974f2d3ee6c0e6ac926b533f65bbdd3697d2c2b925bdae5f45b9eed10a67"));
	}
	for(const f of Object.keys(fixtures))for(const pass of ["first","second"])assert.equal(events.filter(e=>e===f+" "+pass+" started").length,1);
	const replay=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
		const batch=await replayPackageSuites({root,fixtures,profile,file,sources,checkBuild: clr?checkNugetBuild:checkRustBuild,positionFacts: clr?dotnetPositionFacts:rustPositionFacts,inspect: ()=>{}});
		const raw=await readFile(join(root,"comparison.json"),"utf8");
		assert.equal(raw,canonicalJson({candidate: product,verifier: lane.verifier,results: batch.results,failures: []}));
		return {...batch,comparison: sha256(raw)};
	});clean();
	const hosted={run: lane.run,job: lane.job,attempt: 1,id: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
	const receipt={scope: "successor-installed-system-corpus",profile,product,verifier: lane.verifier,hosted,inputs,...replay};
	receipt.positions=systemCorpusClaims(profile,receipt);
	await writeFile(resolve(output),canonicalJson(receipt),{flag: "wx"});console.log(receipt.positions.length,"installed "+profile+" positions");
}

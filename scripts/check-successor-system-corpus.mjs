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
import {compareCargoDeliveries,compareNugetDeliveries,repairedCargoLane,repairedNugetLane,systemCorpusClaims,systemLanes} from "./lib/successor-system-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {reinstallNugetRelease} from "./lib/repaired-nuget-resolution.mjs";
import {cargoCorpusInputs,cargoNegativeSources,reinstallCargoRelease} from "./lib/repaired-cargo-corpus.mjs";

const args=process.argv.slice(2),control=["--nuget-restore-control","--cargo-restore-control"].includes(args.at(-1))?args.pop():null;
const repair=args.at(-3)==="--repair",ids=repair?args.splice(-3).slice(1):[];
for(const id of ids)assert.match(id,/^[1-9]\d*$/u);
const [profile,checkout,output,saved,...rest]=args;if(control)assert.equal(profile,control==="--nuget-restore-control"?"dotnet":"rust");assert.ok(!(control&&repair));
assert.ok(Object.hasOwn(systemLanes,profile)&&output&&!rest.length);
const preflightRepair=output==="--check-repaired-inputs";
if(control||repair)assert.ok(!output.startsWith("--"));
const cwd=await realpath(checkout),clr=profile==="dotnet",select=clr?repairedNugetLane:repairedCargoLane;
const lane=repair?select(...ids.map(Number)):systemLanes[profile],product=preflightRepair?workshopPackageProduct:lane.artifactProduct;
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
	if(!clr&&preflightRepair)
	{
		const {source}=cargoCorpusInputs(f,file);assert.equal(source,sources[f]);
		const helper=file("tests/helpers/rust-"+dir.split("/").at(-2).replace(/-consumers$/u,"")+"-install.mjs");
		s.negativeSources=cargoNegativeSources(f,helper).map(p=>p.sourceSha256);
	}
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
	const installs={},named={},namedDigests={};
	const replay=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
		if(repair&&!clr)for(const f of Object.keys(fixtures))
		{
			const b=await readFile(join(root,f,"first/by-name.json"));named[f]=JSON.parse(b);assert.equal(b.toString(),canonicalJson(named[f]));
			namedDigests[f]=sha256(b);assert.equal(events.filter(e=>e===f+" named Cargo releases "+namedDigests[f]).length,1);
		}
		const inspect=async(f,row,dir)=>{
			if(!control&&!repair)return;
			// The archive checker proves equality before resolving shared second-pass bytes.
			if(dir===join(root,f,"first",row.path))(installs[f]??={})[row.path]=clr?await reinstallNugetRelease(f,row,dir):await reinstallCargoRelease({suite: f,row,dir,...cargoCorpusInputs(f,file)});
		};
		const batch=await replayPackageSuites({root,fixtures,profile,file,sources,checkBuild: clr?checkNugetBuild:checkRustBuild,positionFacts: clr?dotnetPositionFacts:rustPositionFacts,inspect});
		const raw=await readFile(join(root,"comparison.json"),"utf8");
		assert.equal(raw,canonicalJson({candidate: product,verifier: lane.verifier,results: batch.results,failures: []}));
		return {...batch,comparison: sha256(raw)};
	});clean();
	const hosted={run: lane.run,job: lane.job,attempt: 1,id: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
	const scope=repair?"repaired-installed-"+(clr?"nuget":"cargo")+"-corpus":"successor-installed-system-corpus";
	const receipt={scope,profile,product,verifier: lane.verifier,hosted,inputs,...replay,...repair?{installs}:{},...repair&&!clr?{named,namedDigests}:{}};
	receipt.positions=systemCorpusClaims(profile,receipt,lane);
	if(repair)
	{
		const earlier=await readFile(new URL("../docs/evidence/successor-c601940/"+(clr?"nuget":"cargo")+"-corpus-hosted.json",import.meta.url));
		receipt.earlierDeliveries=(clr?compareNugetDeliveries:compareCargoDeliveries)(earlier,receipt);
	}
	if(control)
	{
		for(const f of Object.keys(fixtures))assert.deepEqual(Object.keys(installs[f]).sort(),["ordinary-source","reviewed-ir"]);
		const ecosystem=clr?"NuGet":"Cargo";await writeFile(resolve(output),canonicalJson({scope: "prior-"+ecosystem.toLowerCase()+"-restore-control-no-repair-credit",product,hosted,installs}),{flag: "wx"});console.log("Six original "+ecosystem+" restores verified: historical control only.");
	}
	else
	{await writeFile(resolve(output),canonicalJson(receipt),{flag: "wx"});console.log(receipt.positions.length,"installed "+profile+" positions");}
}

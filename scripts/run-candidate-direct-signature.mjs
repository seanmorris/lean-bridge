/** @file Build a selected public signature fixture twice per author route, then exercise the installed handoff. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {access,cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {dependentPaths,engines} from "./lib/candidate-dependent-contract.mjs";
import {runDependentConsumers} from "./lib/candidate-dependent-install.mjs";
import {npmContractArchive} from "./lib/candidate-npm-contracts.mjs";
import {specializationFixture,specializationSelection} from "./lib/candidate-specialization.mjs";
import {finContract,finFixture,finSelection} from "./lib/candidate-npm-fin-callbacks.mjs";
import {elaborateFinAuthors} from "./lib/candidate-fin-author-preflight.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkSignatureInputs} from "./lib/repaired-npm-signature-inputs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor";if(successor)args.shift();
const candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,dest,mode,...rest]=args;assert.ok(checkout && dest && !rest.length && [undefined,"direct-dependent","specializations","fin-callbacks"].includes(mode));
const fin=mode==="fin-callbacks",specialized=mode==="specializations",suite=mode??"direct-dependent",leanFile=fin?"ReviewedCallbacks.lean":specialized?"Specialized.lean":"DependentSignatures.lean";
const cwd=await realpath(checkout),out=resolve(dest),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
assert.equal(await realpath(process.cwd()),cwd);assert.equal(process.env.LEAN_BRIDGE_TYPE_CORPUS_BROWSERS,engines.join(","));
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const lock=successor?JSON.parse(git("show",candidate+":package-lock.json")):null;
const load=p=>import(pathToFileURL(join(cwd,p)).href);
const {dependentSignatureFixture,dependentSignatureSelection}=await load("tests/helpers/dependent-signature-fixture.mjs");
const fixture=fin?finFixture:specialized?specializationFixture:dependentSignatureFixture,select=fin?finSelection:specialized?specializationSelection:dependentSignatureSelection;
const {lakeInputState,saveLakeFile: save}=await load("tests/helpers/lake-workspace.mjs");
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const {buildComponentNpmPackages}=await load("src/release/component-npm-package.mjs");
const {refinementEngineTransport}=await load("tests/helpers/refinement-engine.mjs");
const runtimeRoot=join(cwd,"build/lean-link-spike/lazy");
const environment={...process.env,LEAN_BRIDGE_BUILD_BACKEND: "nix",LEAN_BRIDGE_RUNTIME_ROOT: runtimeRoot};
const fixtureFiles=git("ls-tree","-r","--name-only",candidate,"--",fixture).toString().trim().split("\n");
assert.ok(fixtureFiles.includes(fixture+"/"+leanFile));const sources={};
for(const path of fixtureFiles)
{
	const b=git("show",candidate+":"+path);assert.deepEqual(await readFile(join(cwd,path)),b);sources[path.slice(fixture.length+1)]=sha256(b);
}
if(specialized)
{
	const file="tests/fixtures/specialization-consumers/javascript.mjs",original=git("show",candidate+":"+file);
	assert.deepEqual(await readFile(join(cwd,file)),original);assert.deepEqual(await readFile(new URL("../"+file,import.meta.url)),original);
	const {assertSignatureSpecializationIr}=await load("tests/helpers/signature-specialization-browser.mjs");
	for(const route of dependentPaths) assertSignatureSpecializationIr(select(route).expected);
}
if(fin)
{
	const {generateJavaScriptPackage}=await load("src/backends/javascript/generate.mjs");
	const {reviewedCallbackFinReview}=await load("tests/helpers/reviewed-callback-fin-fixture.mjs");
	for(const route of dependentPaths)
	{
		const {expected}=select(route);assert.deepEqual(expected,reviewedCallbackFinReview({hostReply: true}));
		finContract(expected,generateJavaScriptPackage(expected)["index.d.ts"]);
	}
}
if(dest==="--preflight")
{
	for(const route of dependentPaths) assert.equal(select(route).reviewed,route==="reviewed-ir");
	if(repair)
	{
		const trees=[],{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),scratch=await mkdtemp(join(tmpdir(),"lb-signature-inputs-"));
		try
		{for(const route of dependentPaths)
		{
			const project=join(scratch,route),spec=select(route);await cp(join(cwd,fixture),project,{recursive: true});
			await save(project,"lean-bridge.exports.json",canonicalJson(spec.configuration));if(spec.reviewed)await save(project,"api.binding-ir.json",canonicalJson(spec.expected));
			trees.push((await inspectLeanProject(project)).sourceTreeSha256);
		}}finally
		{await rm(scratch,{recursive: true});}
		const client="tests/fixtures/candidate-npm-consumers/",hashSource=async p=>sha256(await readFile(new URL("../"+p,import.meta.url)));
		const source=await hashSource(specialized?"tests/fixtures/specialization-consumers/javascript.mjs":client+suite+".mjs");
		const typed=await hashSource(client+(fin?"reviewedcallbacks":specialized?"specialized":"dependentsignatures")+".ts"),extra=specialized?await hashSource(client+"specialized-node.mjs"):null;
		console.log(suite+" repaired inputs "+checkSignatureInputs(suite,{sources,source,typed,extra,trees}));
	}
	if(fin && process.env.LEAN_BRIDGE_LEAN_PREFIX) await elaborateFinAuthors(cwd,load,process.env.LEAN_BRIDGE_LEAN_PREFIX);
	console.log("Verified "+suite+" candidate source, both author route selections and helper imports");process.exit(0);
}
const externalEngine=await realpath(resolve(process.env.LEAN_BRIDGE_LAKE_ENGINE));await access(externalEngine,constants.X_OK);
await mkdir(out);const routes={};
for(const route of dependentPaths)
{
	const selected=select(route),dir=join(out,route);await mkdir(dir);
	await save(dir,"lean-bridge.exports.json",canonicalJson(selected.configuration));
	if(selected.reviewed) await save(dir,"api.binding-ir.json",canonicalJson(selected.expected));
	const builds=[];
	for(const pass of ["first","second"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-direct-dependent-author-")),projectRoot=join(scratch,"project"),outputRoot=join(scratch,"release"),record=join(dir,pass);
		try
		{
			console.log(route+" "+pass+": building "+(fin?"bounded Lean and host callback replies":specialized?"closed Lean specializations":"dependent(bound, value)"));await mkdir(projectRoot);
			for(const path of Object.keys(sources)) await cp(join(cwd,fixture,path),join(projectRoot,path));
			await cp(join(dir,"lean-bridge.exports.json"),join(projectRoot,"lean-bridge.exports.json"));
			if(selected.reviewed) await cp(join(dir,"api.binding-ir.json"),join(projectRoot,"api.binding-ir.json"));
			const before=await lakeInputState(projectRoot);
			await buildCanonicalProject({projectRoot,outputRoot,engineRoot: cwd,environment,targets: ["npm"],runner: refinementEngineTransport({externalEngine})}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			assert.deepEqual(await lakeInputState(projectRoot),before);
			const bundleRoot=join(outputRoot,"bundle"),ir=await readFile(join(bundleRoot,"binding/binding-ir.json"));assert.equal(reviewedContractDifference(selected.expected,JSON.parse(ir)),null);
			const release=await buildComponentNpmPackages({bundleRoot,runtimeRoot,outputRoot: join(scratch,"npm")});
			const handoff=join(record,"handoff");await mkdir(handoff,{recursive: true});
			for(const name of [release.report.package.archive,release.report.runtime.archive,"component-package-receipt.json","verify-component-package-receipt.mjs"]) await cp(join(release.output,name),join(handoff,name));
			const facts=await npmContractArchive(handoff,suite,null,route);assert.equal(facts.ir,sha256(ir));
			for(const name of ["binding/binding-ir.json","locks/compiler-adapters.json","locks/component-build-plan.json","metadata/provenance.json"]) await save(record,name,await readFile(join(bundleRoot,name)));
			builds.push(facts);await save(record,"author-inputs.json",canonicalJson(before.map(({path,mode,sha256: digest})=>({path,mode,sha256: digest}))));
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	assert.deepEqual(builds[0],builds[1]);assert.deepEqual(await readFile(join(dir,"first/author-inputs.json")),await readFile(join(dir,"second/author-inputs.json")));
	const scratch=await mkdtemp(join(tmpdir(),"lb-direct-dependent-install-"));
	try
	{
		const consumers=await runDependentConsumers({handoff: join(dir,"first/handoff"),scratch,load,route,facts: builds[0],specialized,fin,lock});
		routes[route]={builds,consumers};await save(dir,"consumers.json",canonicalJson(consumers));
	}
	finally
	{await rm(scratch,{recursive: true});}
	clean();
}
const [a,b]=dependentPaths.map(r=>routes[r].builds[0]);assert.equal(a.runtime,b.runtime);assert.notEqual(a.receipt,b.receipt);
await writeFile(join(out,"comparison.json"),canonicalJson({candidate,verifier,sources,routes}),{flag: "wx"});

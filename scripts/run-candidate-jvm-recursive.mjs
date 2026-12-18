/** @file Independently rebuild Maven packages and run the pinned recursive Java and Kotlin callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRecursiveJvmBuilds,observeRecursiveJvmBuild,recursiveJvmControl} from "./lib/repaired-jvm-recursive-builds.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [directory,route,destination,...extra]=args,candidate=repair?workshopPackageProduct:corpusCandidate;
assert.ok(directory && ["ordinary","reviewed"].includes(route) && destination && !extra.length);
const cwd=await realpath(directory),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),helper=n=>load("tests/helpers/"+n+".mjs");
const {nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities,nativeRecursiveCallableReviewedIr}=await helper("native-recursive-callable-fixture");
const {jvmRecursiveCallableDocumentation}=await helper("jvm-recursive-callable-docs");
const {jvmStructuredCallableConsumer: source,jvmStructuredCallableRejections}=await helper("jvm-structured-callable-fixture");
const {jvmRecursiveCallableRejections}=await helper("jvm-recursive-callable-types");
const {installedJvmCorpus}=await helper("type-corpus-jvm"),{prepareJvmCorpusDependencies}=await helper("type-corpus-jvm-tools");
const {nativeFixtureEnvironment,copiedCleanEnvironment: cleanEnvironment}=await helper("copied-fixture-install");
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await helper("package-set");
const fixture="tests/fixtures/onboarding/structured-callables",inputs={},profiles=["java","kotlin"],examples={};
const docPaths=["docs/publish/maven.md",...profiles.map(p=>"docs/consume/"+p+".md")];
const artifacts=git("ls-tree","-r","--name-only",candidate,fixture,"tests/fixtures/structured-callable-consumers").toString().trim().split("\n");
for(const file of [...docPaths,...artifacts.filter(f=>f.startsWith(fixture+"/") || /\/(java(?:-values|-recursive)?\.java|kotlin(?:-values|-recursive)?\.kt|wit-aliases\.lean)$/u.test(f))])
{
	const b=git("show",candidate+":"+file);assert.deepEqual(await readFile(file),b);inputs[file]=sha256(b);
}
const documentation=await jvmRecursiveCallableDocumentation(),ir=nativeRecursiveCallableReviewedIr();
const control=repair?await recursiveJvmControl():null;
if(repair)
{assert.deepEqual(inputs,control.inputs);assert.equal(sha256(canonicalJson(ir)),control.reviewSha);}
const tree={kind: "named",id: "lean:Structured.Tree"},declaration=ir.declarations.find(d=>d.source.declaration==="Structured.callRecursive");
const callback=ir.types.find(t=>t.id===declaration.parameters[1].type.id).callable;
assert.deepEqual([declaration.parameters[0].type,declaration.result.type,callback.parameters[0].type,callback.result.type],[tree,tree,tree,tree]);
const rejections=p=>[...jvmStructuredCallableRejections(p),...jvmRecursiveCallableRejections(p)];
for(const profile of profiles)
{
	const java=profile==="java",ext=java?"java":"kt";
	const original=await readFile("tests/fixtures/structured-callable-consumers/"+profile+"-recursive."+ext,"utf8");
	assert.match(original,/Api\.callRecursive\(/u);assert.match(original,/cyclic/u);
	assert.equal(rejections(profile).length,java?23:27);
	examples[profile]=[{id: "recursive-public-consumer",main: "RecursiveChecks",file: "RecursiveChecks."+ext,source: original,stdout: JSON.stringify({profile,recursiveChecks: java?661:658})+"\n"},documentation.examples[profile]];
}
if(destination==="--preflight")
{console.log(route+": verified original authors, typed callers and compiler rejections");process.exit(0);}
assert.equal(await realpath("."),cwd);
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const out=resolve(destination);await mkdir(out);
const save=(f,o)=>writeFile(f,canonicalJson(o),{flag: "wx"});
const scratch=await mkdtemp(join(tmpdir(),"jvm-candidate-recursive-")),builds=[],captures=[];
try
{
	const environment=nativeFixtureEnvironment(profiles);
	const handoff=join(out,"handoff"),prepared=join(scratch,"install-inputs");
	for(const pass of ["first","second"])
	{
		const root=await mkdtemp(join(scratch,pass+"-")),projectRoot=join(root,"project"),outputRoot=join(root,"release");
		await cp(fixture,projectRoot,{recursive: true});
		await writeFile(join(projectRoot,"Structured.lean"),documentation.source);
		await save(join(projectRoot,"lean-bridge.exports.json"),{schemaVersion: 1,modules: ["Structured"],targets: {maven: {name: "org.leanbridge:structured",version: "1.0.0"}},...route==="ordinary"?{exports,arities}:{}});
		if(route==="reviewed") await save(join(projectRoot,"structured.binding-ir.json"),ir);
		console.log(route+"/"+pass+": building original Maven package");
		const cache={policy: "off",directory: null},build=await buildCanonicalProject({projectRoot,outputRoot,targets: ["maven"],environment,cache});
		const {receipt,receiptSha256}=await retainPackageSetEvidence(outputRoot,pass==="first"?handoff:join(root,"comparison-handoff"));
		const path=join(outputRoot,"native/component/model.json"),bytes=await readFile(path),model=JSON.parse(bytes);
		assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
		assert.deepEqual([pkg.name,pkg.target,pkg.version,pkg.runtimeDelivery,pkg.requires],["org.leanbridge:structured","maven","1.0.0","embedded",[]]);
		assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed");assert.equal(model.copiedGraph.callbacks.length,18);
		const facts={sourceTreeSha256: receipt.source.treeSha256,receiptSha256,modelSha256: sha256(bytes),bindingIrSha256: model.bindingIrSha256,packages: receipt.packages};
		if(repair)
		{
			const {readExportConfiguration}=await load("src/analyze/export-configuration.mjs"),config=await readExportConfiguration(projectRoot);
			captures.push(await observeRecursiveJvmBuild({pass,route,projectRoot,outputRoot,cache,build,config,receipt,receiptSha256,model}));
		}
		if(pass==="first")
		{
			await cp(handoff,prepared,{recursive: true});await copyFile(path,join(out,"model.json"));
			for(const name of ["lean-bridge.exports.json",...route==="reviewed"?["structured.binding-ir.json"]:[]]) await copyFile(join(projectRoot,name),join(out,name));
		}
		else assert.deepEqual(facts,builds[0],route+" package identity across independent build directories");
		builds.push(facts);await rm(root,{recursive: true});await assert.rejects(access(root),{code: "ENOENT"});
	}
	const [pkg]=builds[0].packages,jar=pkg.artifacts.find(a=>a.path.endsWith(".jar")),pom=pkg.artifacts.find(a=>a.path.endsWith(".pom"));
	assert.equal(pkg.artifacts.length,2);assert.ok(jar && pom);
	const prereqs=await mkdtemp(join(scratch,"deps-"));
	const dependencies=repair?await (await import("./lib/candidate-jvm-maven-prerequisites.mjs")).provideLockedMavenDependencies({handoff: prepared,pkg}):await prepareJvmCorpusDependencies({directory: prereqs,handoff: prepared,pkg,environment,clean: cleanEnvironment});
	if(repair)
	{
		const f=builds[0];checkRecursiveJvmBuilds(captures,{route,tree: f.sourceTreeSha256,binding: f.bindingIrSha256,runtime: pkg.runtimeIdentity,receipt: f.receiptSha256,archive: jar.sha256,pom: pom.sha256},control,JSON.parse(await readFile(join(out,"lean-bridge.exports.json"))));
		console.log("Verified recursive Maven author captures: "+sha256(canonicalJson(captures)));
	}
	await rm(prereqs,{recursive: true});
	const observations={};
	for(const profile of profiles)
	{
		console.log(route+"/"+profile+": offline install, compile, remove handoff, run and relocate");
		const local=join(scratch,"handoff-"+profile);await cp(prepared,local,{recursive: true});
		const result=await installedJvmCorpus({
			library: {name: "Structured",jvmModule: "org.leanbridge.structured"}
			, profile
			, consumer: join(scratch,"consumers")
			, handoff: local
			, pkg
			, dependencies
			, environment
			, clean: cleanEnvironment
			, fixture: {source,signatures: ()=>canonicalJson(ir.declarations),rejections,examples: p=>examples[p],removeHandoffBeforeExecution: true}
		});
		const {jvm,observation}=result;
		for(const k of ["offline","emptyRepository","emptyUserHome","resolvedClasspathOnly","installedSourcesRemoved","compilerFreeExecution","runtimeOnlyExecution","normalExitCleanup","repeatExecution","localLibraries","publicApiOnly","runtimeOverridesDisabled","exactPublicSignatures","handoffRemovedBeforeExecution"]) assert.equal(jvm[k],true,k);
		assert.equal(jvm.archiveSha256,jar.sha256);assert.equal(jvm.pomSha256,pom.sha256);
		assert.equal(jvm.bindingIrSha256,builds[0].bindingIrSha256);assert.equal(jvm.signaturesSha256,sha256(canonicalJson(ir.declarations)));
		assert.equal(jvm.consumerSourceSha256,sha256(source(profile)));assert.deepEqual(observation.errors,[]);
		assert.equal(observation.profile,profile);assert.match(observation.apiLocation,/\/relocated\/package\.jar$/u);
		assert.deepEqual(jvm.documentation,examples[profile].map(e=>({id: e.id,sourceSha256: sha256(e.source),stdout: e.stdout,archiveSha256: jar.sha256,sourceFreeExecution: true,runtimeOnlyExecution: true,normalExitCleanup: true})));
		const positive=observation.results.find(r=>r.id==="structured/assertions");assert.equal(positive.status,"matched");
		assert.equal(Number(positive.observed.integer),profile==="java"?257978:177270);
		const rejected=observation.results.filter(r=>r.status==="rejected-at-compile-time");
		assert.deepEqual(rejected.map(r=>[r.id,r.sourceSha256,r.diagnostics.map(d=>d.code)]),rejections(profile).map(r=>[r.id,sha256(r.source),[r.expectation.diagnostic].flat()]));
		await save(join(out,profile+".json"),result);observations[profile]=sha256(canonicalJson(result));
	}
	clean();await save(join(out,"comparison.json"),{schemaVersion: 1,candidate,verifier,route,inputs,builds,observations,...repair?{captures}:{}});
}
finally
{await rm(scratch,{recursive: true});}

/** @file Reconstruct the immutable authors and verify the actual installed JAR, POM and runtime-only consumer reports. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./lib/evidence-comparison.mjs";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {checkRecursiveJvmCaller,jvmRecursivePositions} from "./lib/candidate-jvm-recursive.mjs";
import {jvmNestedAliasWitness} from "./lib/candidate-nested-alias.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRecursiveJvmBuilds,recursiveJvmControl} from "./lib/repaired-jvm-recursive-builds.mjs";
import {checkJvmHostedResolution,withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {installRecursiveJvmCaller} from "./lib/repaired-jvm-recursive-installs.mjs";

const args=process.argv.slice(2),installing=["--install-control","--install-repaired"].includes(args[0]);
const repair=installing&&args.shift()==="--install-repaired",candidate=repair?workshopPackageProduct:corpusCandidate;
const verifier=repair?args.shift():"796b10fabe12b6eb45140e59b41c61b9c9b92e84",runId=repair?Number(args.shift()):48157781683,jobId=repair?Number(args.shift()):147801770456;
assert.match(verifier,/^[0-9a-f]{40}$/u);assert.ok([runId,jobId].every(n=>Number.isSafeInteger(n)&&n>0));
const [checkout,dest,selection,...other]=args;assert.ok(checkout && dest && !other.length && [undefined,"--nested-alias"].includes(selection));if(installing)assert.equal(selection,undefined);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities,nativeRecursiveCallableReviewedIr}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {jvmRecursiveCallableRejections}=await load("tests/helpers/jvm-recursive-callable-types.mjs"),{jvmStructuredCallableRejections,jvmStructuredCallableConsumer}=await load("tests/helpers/jvm-structured-callable-fixture.mjs");
const hash=o=>sha256(canonicalJson(o)),json=b=>{const v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const inputs={},original={},review=nativeRecursiveCallableReviewedIr(),routes=["ordinary","reviewed"],profiles=["java","kotlin"],author={};
const fixture="tests/fixtures/onboarding/structured-callables/",consumers="tests/fixtures/structured-callable-consumers/";
const blob=p=>{const b=git("show",candidate+":"+p);inputs[p]=sha256(b);return b.toString("utf8");};
const block=(doc,heading,language)=>{
	const sections=doc.split(heading+"\n");assert.equal(sections.length,2);
	const match=sections[1].split(/\n#{1,3} /u)[0].match(new RegExp("```"+language+"\n([\\s\\S]*?)\n```","u"));assert.ok(match);return match[1]+"\n";
};
const lean=block(blob("docs/publish/maven.md"),"## Recursive callback values","lean");
let remainder=blob(fixture+"Structured.lean").replace("end Structured",blob(consumers+"wit-aliases.lean")+"\nend Structured");
for(const definition of ["inductive Tree where\n  | leaf (value : Nat)\n  | branch (children : Array Tree)\n","def callRecursive (value : Tree) (callback : Tree → Tree) := callback value\n","def makeRecursive (captured : Tree) : Bool → Tree → Tree := fun selected value => if selected then captured else value\n"])
{
	assert.equal(remainder.split(definition).length,2);remainder=remainder.replace(definition,"");
	assert.ok(lean.replace(/\s+/gu," ").includes(definition.replace(/\s+/gu," ").trim()));
}
for(const p of profiles)
{
	const ext=p==="java"?"java":"kt",program=blob(consumers+p+"-recursive."+ext);
	for(const name of [p,p+"-values"]) assert.equal(await readFile(join(cwd,consumers+name+"."+ext),"utf8"),blob(consumers+name+"."+ext));
	const guide=block(blob("docs/consume/"+p+".md"),"### Recursive callback values",p);
	original[p]={program,guide,structured: jvmStructuredCallableConsumer(p),rejections: [...jvmStructuredCallableRejections(p),...jvmRecursiveCallableRejections(p)]};
	jvmRecursivePositions(review,p,program);
}
const scratch=await mkdtemp(join(tmpdir(),"jvm-recursive-inputs-"));
try
{
	for(const route of routes)
	{
		const dir=join(scratch,route);await mkdir(dir);
		for(const n of ["lean-toolchain","lakefile.toml","package.json"]) await writeFile(join(dir,n),blob(fixture+n),{flag: "wx"});
		await writeFile(join(dir,"Structured.lean"),lean+"\n"+remainder,{flag: "wx"});
		const config={schemaVersion: 1,modules: ["Structured"],targets: {maven: {name: "org.leanbridge:structured",version: "1.0.0"}},...route==="ordinary"?{exports,arities}:{}};
		await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		if(route==="reviewed") await writeFile(join(dir,"structured.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		author[route]={config,tree: (await inspectLeanProject(dir)).sourceTreeSha256};
	}
}
finally
{await rm(scratch,{recursive: true});}
assert.notEqual(author.ordinary.tree,author.reviewed.tree);
const control=installing?await recursiveJvmControl():null;
if(control)
{assert.deepEqual(inputs,control.inputs);assert.equal(hash(review),control.reviewSha);assert.deepEqual(routes.map(r=>author[r].tree),control.routes.map(r=>r.tree));}
if(dest==="--preflight")
{console.log(JSON.stringify(Object.fromEntries(routes.map(k=>[k,author[k].tree]))));process.exit(0);}
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId),job=singleAttemptJob(api,run),list=api("runs/"+runId+"/artifacts?per_page=100");
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const verified=[],roots=new Set(),wire=installing?git("show",candidate+":tests/fixtures/type-corpus/consumers/Wire.java").toString("utf8"):null;
/**
 * Replay both recursive JVM author routes and their installed applications.
 *
 * @param install - Install the package and invoke the downstream checks.
 */
async function replay(install)
{
	for(const route of routes)
	{
		const suite="jvm-recursive-"+route,tag=repair?"repaired-jvm-recursive":"jvm-recursive",execution="Rebuild twice and exercise the installed "+route+" JAR",uploadStep="Retain "+route+" original Maven package and caller observations";
		const lane={verifier,run: runId,job: jobId,host: "jvm",artifactProduct: candidate,tag,only: suite,requireSuccess: true,workflow: "candidate-jvm-recursive.yml",title: "Installed recursive callbacks in Java and Kotlin",setup: ["Check out the verifier","Check out the immutable candidate","Install the pinned tools and verify both original fixtures",...repair?["Verify the offline third-party Maven repository"]:[],execution],execution: "Require both installed routes",uploadStep,maxMiB: 160};
		const choices=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+candidate+"-"+verifier);assert.equal(choices.length,1);
		const a=api("artifacts/"+choices[0].id);assert.equal(a.id,choices[0].id);checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
		assert.ok(job.steps.find(s=>s.name===execution).number<job.steps.find(s=>s.name===uploadStep).number);
		assert.deepEqual(events.filter(s=>s.startsWith(route+"/")),[...["first","second"].map(p=>route+"/"+p+": building original Maven package"),...profiles.map(p=>route+"/"+p+": offline install, compile, remove handoff, run and relocate")]);
		const checked=await withBoundedCandidateArchive(a,null,lane.maxMiB,async dir=>{
		const read=p=>readFile(join(dir,p)),c=json(await read("comparison.json"));
		assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.route,c.inputs],[1,candidate,verifier,route,inputs]);
		const dirSet=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dirSet,"package-set-receipt.json")});
		const tree=author[route].tree;assert.equal(receipt.source.treeSha256,tree);assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
		assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.target,pkg.ecosystem,pkg.runtimeDelivery,pkg.requires],["org.leanbridge:structured","1.0.0","component","maven","maven","embedded",[]]);
		const expected=["archives/structured-1.0.0.jar","archives/structured-1.0.0.pom"];assert.deepEqual(pkg.artifacts.map(f=>f.path).sort(),expected);
		const [jar,pom]=expected.map(path=>pkg.artifacts.find(f=>f.path===path));
		const files=readClosedPackageZip(await read("handoff/"+jar.path)),prefix="META-INF/lean-bridge/",mr=prefix+"package-receipt.json",manifestSha=sha256(files.get(mr)),m=json(files.get(mr));
		assert.deepEqual([m.schemaVersion,m.kind,m.ecosystem,m.name,m.version,m.glibcMinimumVersion,m.runtimeIdentity],[1,"lean-bridge-ordinary-maven-package","maven",pkg.name,pkg.version,"2.38",pkg.runtimeIdentity]);
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),mr].sort());
		for(const [name,v] of Object.entries(m.files))
		{const b=files.get(name);assert.deepEqual([b.length,sha256(b)],[v.bytes,v.sha256]);}
		assert.deepEqual(files.get("META-INF/maven/org.leanbridge/structured/pom.xml"),await read("handoff/"+pom.path));
		const raw=await read("model.json"),model=json(raw),ir=json(files.get(prefix+"component/binding-ir.json"));
		assert.deepEqual(files.get(prefix+"component/model.json"),raw);assert.deepEqual(ir,model.bindingIr);
		assert.equal(hashBindingIr(ir),model.bindingIrSha256);assert.equal(m.bindingIrSha256,model.bindingIrSha256);assert.deepEqual(m.sourceIdentity,model.sourceIdentity);
		assert.equal(m.sourceIdentity.sourceTreeSha256,tree);assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed"?canonicalJson(review):null);
		assert.deepEqual(json(await read("lean-bridge.exports.json")),author[route].config);
		if(route==="reviewed") assert.deepEqual(json(await read("structured.binding-ir.json")),review);
		const facts={sourceTreeSha256: tree,receiptSha256: result.receiptSha256,modelSha256: sha256(raw),bindingIrSha256: model.bindingIrSha256,packages: receipt.packages};
		assert.deepEqual(c.builds,[facts,facts]);const callers={},aliases={},installs={};
		const row={route,tree,archive: jar.sha256,pom: pom.sha256,receipt: facts.receiptSha256,runtime: pkg.runtimeIdentity,manifest: manifestSha,model: facts.modelSha256,binding: facts.bindingIrSha256,comparison: hash(c),observations: c.observations,callers};
		if(repair)
{
			checkRecursiveJvmBuilds(c.captures,row,control,author[route].config,roots);
			assert.equal(events.filter(s=>s==="Verified recursive Maven author captures: "+hash(c.captures)).length,1);
}
		assert.deepEqual(Object.keys(c.observations).sort(),profiles);
		for(const p of profiles)
		{
			const r=json(await read(p+".json"));assert.equal(hash(r),c.observations[p]);
			callers[p]=checkRecursiveJvmCaller(r,p,original[p],{jar,pom,manifest: m,manifestSha,ir,review});
			if(selection||install)aliases[p]=jvmNestedAliasWitness({profile: p,program: original[p].program,result: r,ir,review,files,caller: callers[p]});
			if(install)
{
				checkJvmHostedResolution("structured-callables",r.jvm,pkg,jar,pom);
				installs[p]=await installRecursiveJvmCaller(install,dirSet,r,p,original[p],wire);
}
		}
		const paths=["comparison.json","model.json","lean-bridge.exports.json",...profiles.map(p=>p+".json"),...route==="reviewed"?["structured.binding-ir.json"]:[],...["package-set-receipt.json","package-set-receipt.json.sha256",...expected].map(p=>"handoff/"+p)];
		assert.deepEqual(await nativeArtifactPaths(dir),paths.sort());
		return {...row,...selection||install?{aliases}:{},...install?{installs}:{},...repair?{captures: c.captures}:{}};
		});
		verified.push({...checked,upload: a.id,bytes: a.size_in_bytes,digest: a.digest});
	}
}
if(installing)await withRepairedMavenInstaller(replay);else await replay();
for(const key of ["tree","archive","receipt","model","binding","upload","comparison"]) assert.notEqual(verified[0][key],verified[1][key],key);
assert.equal(verified[0].runtime,verified[1].runtime);clean();
if(repair)assert.equal(roots.size,8);
if(installing&&!repair)
{
	const aliasRaw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/jvm-nested-alias.json",import.meta.url));
	assert.equal(sha256(aliasRaw),"650a9553aea2d51f15932d80b9fcad2437f643d997d03d1ddc711e6bad3d7b16");
	assert.deepEqual(verified.map(row=>withoutEvidenceFields(row,"aliases","installs")),control.routes);
	assert.deepEqual(verified.map(row=>withoutEvidenceFields(row,"installs")),JSON.parse(aliasRaw).routes);
	assert.equal(sha256(log),control.log);
}
const scope=installing?(repair?"repaired-installed-recursive-jvm":"historical-recursive-jvm-installer-control"):selection?"installed-jvm-nested-alias":"installed-jvm-recursive";
const bytes=canonicalJson({schemaVersion: 1,scope,candidate,verifier,run: runId,job: jobId,attempt: 1,log: sha256(log),inputs,reviewSha: hash(review),routes: verified});
await writeFile(resolve(dest),bytes,{flag: "wx"});console.log("Verified original recursive Maven packages: "+sha256(bytes));

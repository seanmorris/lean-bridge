/** @file Authenticate the original PHP runtime, package set, staged authors, clean installs and weak/strict consumer observations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {recursivePortableReview} from "./lib/candidate-portable-recursive.mjs";
import {checkRecursiveComposerBuild,composerProgram,recursiveComposerSites} from "./lib/candidate-recursive-composer.mjs";
import {phpProbeHeaderWitness,phpRecursiveNativeProbe,stagePhpRecursiveProbe} from "./lib/candidate-php-recursive-header.mjs";

const [checkout,dest,saved,...more]=process.argv.slice(2);assert.ok(checkout&&dest&&!more.length);
const cwd=await realpath(checkout),out=resolve(dest),zip=saved&&await realpath(saved),git=(...args)=>execFileSync("git",args,{cwd}),blob=k=>git("show",candidate+":"+k);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p))),hash=v=>sha256(canonicalJson(v)),parse=b=>{const v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {nativeSharedRuntimeHeader}=await load("src/build/native-component.mjs");
assert.deepEqual({bytes: Buffer.byteLength(nativeSharedRuntimeHeader),sha256: sha256(nativeSharedRuntimeHeader)},phpProbeHeaderWitness.linux);
assert.equal(sha256(stagePhpRecursiveProbe(blob("tests/helpers/"+phpRecursiveNativeProbe))),phpProbeHeaderWitness.staged);
const {phpRecursiveCallableDocumentation}=await load("tests/helpers/php-recursive-callable-docs.mjs");
const {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const suite="php-recursive-callables",routes=["ordinary-source","reviewed-ir"],fixture="tests/fixtures/onboarding/structured-callables/",reviewed=nativeRecursiveCallableReviewedIr();
assert.equal(hash(reviewed),recursivePortableReview);const sites=recursiveComposerSites(reviewed,blob(composerProgram).toString());
const lane={
	verifier: "4f40d1fba45d00c16bc7761a75c9ddc6918daefb"
	, run: 48245858334
	, job: 148104035056
	, host: "php"
	, only: "php-recursive"
	, tag: "php-recursive"
	, workflow: "candidate-php-recursive.yml"
	, title: "Installed weak and strict PHP recursive and nested alias callbacks"
	, requireSuccess: true
	, maxMiB: 160
	, setup: ["Check out the verifier","Check out the immutable candidate","Install the pinned Lean toolchain and downstream Composer tools","Verify the recursive callback sources and original test selection"]
	, execution: "Build both recursive Composer authors twice and run the original PHP consumers"
	, uploadStep: "Retain original recursive Composer archives and both installed reports"};
const author={},inputs={},work=await mkdtemp(join(tmpdir(),"lb-recursive-composer-inputs-")),previous=process.cwd();
try
{
	await symlink(join(cwd,"tests"),join(work,"tests"),"dir");
	for(const p of ["docs/publish/php.md","docs/php.md"])
	{const f=join(work,p),bytes=blob(p);await mkdir(dirname(f),{recursive: true});await writeFile(f,bytes,{flag: "wx"});inputs[p]=sha256(bytes);}
	for(const p of [composerProgram,"tests/"+suite+".test.mjs","tests/helpers/php-recursive-callable-acceptance.mjs","tests/helpers/php-recursive-callable-probes.mjs","tests/helpers/"+phpRecursiveNativeProbe,"tests/helpers/php-recursive-callable-docs.mjs","tests/helpers/native-recursive-callable-fixture.mjs",fixture+"Structured.lean","tests/fixtures/structured-callable-consumers/wit-aliases.lean"])
	{const bytes=blob(p);assert.deepEqual(await readFile(join(cwd,p)),bytes);inputs[p]=sha256(bytes);}
	process.chdir(work);const docs=await phpRecursiveCallableDocumentation();
	for(const route of routes)
	{
		const root=join(work,route),review=route==="reviewed-ir";await mkdir(root);
		const cfg={schemaVersion: 1,modules: ["Structured"],targets: {"php-native": {name: "lean-bridge/structured",version: "1.0.0"}},...review?{}:{exports,arities}};
		for(const f of ["lean-toolchain","lakefile.toml","package.json"])await writeFile(join(root,f),blob(fixture+f),{flag: "wx"});
		await writeFile(join(root,"Structured.lean"),docs.source,{flag: "wx"});await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(review)await writeFile(join(root,"structured.binding-ir.json"),canonicalJson(reviewed),{flag: "wx"});
		author[route]={cfg,tree: (await inspectLeanProject(root)).sourceTreeSha256};
	}
	const trees=Object.fromEntries(routes.map(k=>[k,author[k].tree]));assert.notEqual(...Object.values(trees));
	if(dest==="--preflight")
	{console.log(JSON.stringify({trees,inputs: hash(inputs),sites}));}
	else
	{
		const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);
		const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(list.artifacts.length,1);assert.equal(list.total_count,1);
		const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
		const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));checkUploadEvent(events,a);
		assert.ok(events.some(e=>e.startsWith("Lean (version 4.32.2,")&&e.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
		await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
			const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=parse(raw),expected=["comparison.json"],originals={};
			assert.deepEqual(c,{candidate,verifier: lane.verifier,suite,test: inputs["tests/"+suite+".test.mjs"],probeHeader: phpProbeHeaderWitness,rows: c.rows});
			const stages=["first","second"].flatMap(pass=>[suite+" "+pass+" isolated Linux probe: "+phpProbeHeaderWitness.staged,suite+" "+pass+" started"]);
			assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")||(e.startsWith(suite+" ")&&e.includes(" isolated Linux probe: "))),[...stages,suite+" checked: "+sha256(raw)]);
			assert.deepEqual(c.rows.map(x=>x.path),routes);
			for(const pass of ["first","second"])
{
				const pre=pass+"/";assert.deepEqual(await checkRecursiveComposerBuild(join(root,pass),suite,pass==="second"?join(root,"first"):null),c.rows);
				originals[pass]={report: sha256(await read(pre+"report.json")),tap: sha256(await read(pre+"run.tap"))};expected.push(pre+"report.json",pre+"run.tap");
				for(const row of c.rows)
{
					const prefix=pre+row.path+"/",review=row.path==="reviewed-ir",m=parse(await read(prefix+"model.json"));
					assert.equal(row.tree,trees[row.path]);assert.deepEqual(row.facts.sites,sites);assert.deepEqual(parse(await read(prefix+"lean-bridge.exports.json")),author[row.path].cfg);
					assert.equal(m.sourceIdentity.sourceTreeSha256,trees[row.path]);assert.deepEqual(m.sourceIdentity.modules.filter(x=>x.module==="Structured").map(x=>x.source.sha256),[sha256(docs.source)]);
					assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,review?canonicalJson(reviewed):null);if(review)assert.deepEqual(parse(await read(prefix+"structured.binding-ir.json")),reviewed);
					for(const [id,tool] of [[row.facts.host,"php8.3"],[row.facts.composer,"composer"]])assert.equal(events.filter(e=>e===id+"  /usr/bin/"+tool).length,1);
					expected.push(...["model.json","lean-bridge.exports.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...review?["structured.binding-ir.json"]:[],...pass==="first"?["handoff/"+row.archive.path]:[]].map(n=>prefix+n));
}
}
			assert.deepEqual(await nativeArtifactPaths(root),expected.sort());clean();
			const compact=canonicalJson({...c,schemaVersion: 1,scope: "installed-composer-recursive-and-nested-alias",inputs,trees,comparison: sha256(raw),originals,log: sha256(log),hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
			await writeFile(out,compact,{flag: "wx"});console.log("Verified original recursive Composer upload: "+sha256(compact));
		});
	}
}finally
{process.chdir(previous);await rm(work,{recursive: true});}

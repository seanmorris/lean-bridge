/** @file Authenticate and replay both relocated Wasmtime consumer builds against their original source and packages. */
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
import {checkWitRecursiveBuild,witRecursivePrograms,witRecursiveTyped} from "./lib/candidate-wit-recursive-build.mjs";
const [checkout,dest,saved,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&!rest.length);
const cwd=await realpath(checkout),out=resolve(dest),zip=saved&&await realpath(saved),git=(...v)=>execFileSync("git",v,{cwd}),blob=k=>git("show",candidate+":"+k);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {witRecursiveCallableDocumentation}=await load("tests/helpers/wit-recursive-callable-docs.mjs");
const suite="wit-recursive-callable-package",testPath="tests/"+suite+".test.mjs",routes=["ordinary-source","reviewed-ir"],passes=["first","second"],hash=v=>sha256(canonicalJson(v));
const lane={
	run: 48247432973
	, job: 148109279843
	, verifier: "3b11681798269c148e98824cd550933a2b38d45e"
	, only: "wit-recursive"
	, tag: "wit-recursive"
	, workflow: "candidate-wit-recursive.yml"
	, title: "Relocated Wasmtime recursive and nested alias callbacks"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check immutable WIT inputs and install pinned Lean and wasm-tools","Install the pinned Wasmtime C API"]
	, execution: "Build both recursive WIT authors twice and execute relocated consumers"
	, uploadStep: "Retain recursive WIT archives and original caller observations"
	, requireSuccess: true
	, maxMiB: 240};
const inputs={},trees={},configs={},work=await mkdtemp(join(tmpdir(),"lb-wit-recursive-inputs-")),prev=process.cwd();
try
{
	const docsFiles=["docs/publish/wit-wasi.md","docs/consume/wit-wasi.md"];
	for(const p of docsFiles)
	{const path=join(work,p),b=blob(p);await mkdir(dirname(path),{recursive: true});await writeFile(path,b,{flag: "wx"});inputs[p]=sha256(b);}
	for(const p of [
		testPath
		, witRecursiveTyped
		, "tests/helpers/wit-recursive-callable-packages.mjs"
		, "tests/helpers/wit-recursive-callable-values.mjs"
		, "tests/helpers/wit-recursive-callable-docs.mjs"
		, "tests/helpers/wit-recursive-callable-malformed.mjs"

		, "tests/helpers/native-recursive-callable-fixture.mjs"
		, "tests/fixtures/onboarding/structured-callables/Structured.lean"
		, "tests/fixtures/structured-callable-consumers/wit-aliases.lean"
		, "scripts/download-pinned-release-asset.sh"]){
		const b=blob(p);assert.deepEqual(await readFile(join(cwd,p)),b);inputs[p]=sha256(b);
		}
	await symlink(join(cwd,"tests"),join(work,"tests"),"dir");process.chdir(work);
	const docs=await witRecursiveCallableDocumentation(),ir=nativeRecursiveCallableReviewedIr();assert.equal(hash(ir),recursivePortableReview);
	const {contract,programs}=witRecursivePrograms(ir,blob(witRecursiveTyped).toString(),docs);
	for(const route of routes)
	{
		const dir=join(work,route),review=route==="reviewed-ir";await mkdir(dir);
		const cfg={schemaVersion: 1,modules: ["Structured"],...review?{}:{exports,arities},targets: {"wit-wasi": {name: "structured",version: "1.0.0"}}};
		for(const [f,b] of Object.entries({"Structured.lean": docs.source,"lean-toolchain": "leanprover/lean4:v4.32.2\n","lakefile.toml": 'name = "structured"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Structured"\n',"lean-bridge.exports.json": canonicalJson(cfg),...review?{"reviewed.binding-ir.json": canonicalJson(ir)}:{}}))await writeFile(join(dir,f),b,{flag: "wx"});
		trees[route]=(await inspectLeanProject(dir)).sourceTreeSha256;configs[route]=cfg;
	}
	assert.notEqual(...Object.values(trees));
	if(dest==="--preflight")console.log(JSON.stringify({trees,inputs: hash(inputs),source: sha256(docs.source),contract,programs}));
	else
	{
		const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);
		const list=api("runs/"+lane.run+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
		const a=api("artifacts/"+list.artifacts[0].id);checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
		const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));checkUploadEvent(events,a);
		await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
			const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw);assert.equal(canonicalJson(c),raw.toString());
			assert.deepEqual(c,{candidate,verifier: lane.verifier,suite,test: inputs[testPath],rows: c.rows});
			assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+sha256(raw)]);
			assert.deepEqual(c.rows.map(r=>r.path),routes);const originals={},expected=["comparison.json"];
			for(const pass of passes)
{
				assert.deepEqual(await checkWitRecursiveBuild(join(root,pass),suite,pass==="second"?join(root,"first"):null),c.rows);
				const pre=pass+"/";originals[pass]={report: sha256(await read(pre+"report.json")),tap: sha256(await read(pre+"run.tap"))};expected.push(pre+"report.json",pre+"run.tap");
				for(const row of c.rows)
{
					const prefix=pre+row.path+"/",review=row.path==="reviewed-ir",m=JSON.parse(await read(prefix+"model.json"));
					assert.equal(row.tree,trees[row.path]);assert.deepEqual(row.programs,programs);assert.deepEqual(row.contract,contract);assert.equal(row.source,sha256(docs.source));
					assert.deepEqual(JSON.parse(await read(prefix+"lean-bridge.exports.json")),configs[row.path]);
					assert.deepEqual(m.sourceIdentity.modules.filter(x=>x.module==="Structured").map(x=>x.source.sha256),[row.source]);
					if(review)
{assert.equal((await read(prefix+"reviewed.binding-ir.json")).toString(),canonicalJson(ir));assert.equal(m.sourceIdentity.reviewedBindingIr.source,canonicalJson(ir));}
					expected.push(...["model.json","lean-bridge.exports.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...review?["reviewed.binding-ir.json"]:[],...pass==="first"?["handoff/"+row.archive.path]:[]].map(f=>prefix+f));
}
}
			assert.deepEqual(await nativeArtifactPaths(root),expected.sort());clean();
			const compact=canonicalJson({...c,schemaVersion: 1,scope: "relocated-wasmtime-recursive-and-alias",inputs,trees,programs,originals,comparison: sha256(raw),log: sha256(log),hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
			await writeFile(out,compact,{flag: "wx"});console.log("Verified original Wasmtime recursive upload: "+sha256(compact));
		});
	}
}finally
{process.chdir(prev);await rm(work,{recursive: true});}

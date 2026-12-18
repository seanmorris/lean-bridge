/** @file Bind the original Zend run, both authors and both clean builds to their installed adapters and actual callers. */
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
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendRecursiveControl,checkRecursiveZendBuilds} from "./lib/repaired-zend-recursive-builds.mjs";
import {portableRecursiveContract,recursivePortableReview} from "./lib/candidate-portable-recursive.mjs";
import {checkZendRecursiveBuild} from "./lib/candidate-zend-recursive-build.mjs";
import {guardedZendLoader} from "./lib/stock-zend-browser-loader.mjs";

const args=process.argv.slice(2),install=args[0]==="--install-control"||args[0]==="--install-repaired",repair=args[0]==="--repair"||args[0]==="--install-repaired";
if(install)args.shift();const enginePath=install?await realpath(args.shift()):null;
if(repair&&!install)args.shift();const origin=repair&&args[1]!=="--preflight"?{verifier: args.shift(),run: Number(args.shift()),job: Number(args.shift())}:null;
if(origin)
{assert.match(origin.verifier,/^[a-f0-9]{40}$/u);assert.ok([origin.run,origin.job].every(n=>Number.isSafeInteger(n)&&n>0));}
const [checkout,dest,saved,...rest]=args;assert.ok(checkout&&dest&&!rest.length);if(repair&&!origin)assert.equal(dest,"--preflight");
const candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),out=resolve(dest),zip=saved&&await realpath(saved),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=guardedZendLoader(p=>import(pathToFileURL(join(cwd,p))),blob);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {createCompiledPhpWasmModel,generateCompiledPhpWasmLeanAdapters}=await load("src/build/php-wasm-graph-model.mjs"),{generateCompiledPhpWasmGraph}=await load("src/build/php-wasm-graph-component.mjs");
const {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {phpRecursiveCallableDocumentation}=await load("tests/helpers/php-recursive-callable-docs.mjs"),{phpWasmRecursiveCallableConsumer}=await load("tests/helpers/php-wasm-recursive-callable-fixture.mjs");
const suite="php-wasm-recursive-callable-packages",testPath="tests/"+suite+".test.mjs",routes=["ordinary-source","reviewed-ir"],hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: Buffer.byteLength(b),sha256: sha256(b)});
const lane={
	run: 48249962889
	, job: 148117630959
	, verifier: "7c6b350cfc5662eaf8a7a21b8c84f6ff2709dc5d"
	, only: "zend-recursive"
	, tag: "zend-recursive"
	, workflow: "candidate-zend-recursive.yml"
	, title: "Installed recursive PHP-Wasm callers in Node and isolated Chromium"
	, setup: ["Check out verifier","Check out the immutable candidate","Check out the exact Lean runtime sources","Install the pinned PHP-Wasm SDK and both downstream hosts","Build the pinned wasm32 Lean runtime"]
	, execution: "Build both Zend authors twice and run the relocated Node and Chromium consumers"
	, uploadStep: "Retain the original Zend packages and relocated execution records"
	, requireSuccess: true
	, maxMiB: 230,
	...repair?{...origin,tag: "repaired-zend-recursive",artifactProduct: candidate}:{}};
const inputs={},trees={},authors={},work=await mkdtemp(join(tmpdir(),"lb-zend-recursive-inputs-")),prev=process.cwd();
try
{
	for(const p of ["docs/publish/php.md","docs/php.md"])
	{const b=blob(p),path=join(work,p);await mkdir(dirname(path),{recursive: true});await writeFile(path,b,{flag: "wx"});inputs[p]=sha256(b);}
	for(const p of [
		testPath
		, "tests/helpers/"+suite+".mjs"
		, "tests/helpers/php-wasm-recursive-callable-hosts.mjs"
		, "tests/helpers/php-wasm-recursive-callable-fixture.mjs"

		, "tests/helpers/php-recursive-callable-docs.mjs"
		, "tests/helpers/php-wasm-graph-packages.mjs"
		, "tests/helpers/php-wasm-graph-browser.mjs"
		, "tests/helpers/type-corpus-php-wasm-browser.mjs"
		, "tests/helpers/native-recursive-callable-fixture.mjs"
		, "tests/fixtures/onboarding/structured-callables/Structured.lean"
		, ...["php-recursive.php","php-wasm-recursive-host.mjs","wit-aliases.lean"].map(k=>"tests/fixtures/structured-callable-consumers/"+k)
		, "src/build/php-wasm-graph-model.mjs"
		, "src/build/php-wasm-graph-component.mjs"
		, "scripts/bootstrap-php-wasm-ci.sh"]){const b=blob(p);assert.deepEqual(await readFile(join(cwd,p)),b);inputs[p]=sha256(b);}
	await symlink(join(cwd,"tests"),join(work,"tests"),"dir");process.chdir(work);
	const docs=await phpRecursiveCallableDocumentation(),ir=nativeRecursiveCallableReviewedIr(),contract=portableRecursiveContract(ir),consumer=sha256(await phpWasmRecursiveCallableConsumer());assert.equal(hash(ir),recursivePortableReview);
	for(const route of routes)
	{
		const dir=join(work,route),review=route==="reviewed-ir";await mkdir(dir);
		const cfg={schemaVersion: 1,modules: ["Structured"],...review?{}:{exports,arities},targets: {"php-wasm": {npm: {name: "@lean-bridge-test/recursive-callables",version: "1.0.0"},composer: {name: "lean-bridge-test/recursive-callables",version: "1.0.0"}}}};
		const files={"Structured.lean": docs.source,"lean-toolchain": "leanprover/lean4:v4.32.2\n","lakefile.toml": 'name = "structured"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Structured"\n',"lean-bridge.exports.json": canonicalJson(cfg),...review?{"reviewed.binding-ir.json": canonicalJson(ir)}:{}};
		for(const [f,b] of Object.entries(files))await writeFile(join(dir,f),b,{flag: "wx"});
		trees[route]=(await inspectLeanProject(dir)).sourceTreeSha256;authors[route]={cfg,sources: Object.fromEntries(Object.entries(files).map(([f,b])=>[f,identity(b)]))};
	}
	assert.notEqual(...Object.values(trees));
	if(repair)
	{
		const old=await zendRecursiveControl();assert.deepEqual([inputs,trees],[old.inputs,old.trees]);
		for(const row of old.rows)
		{assert.deepEqual([row.sources.consumer,row.contract,row.source],[consumer,contract,identity(docs.source).sha256]);}
	}
	if(dest==="--preflight")console.log(JSON.stringify({trees,inputs: hash(inputs),consumer,contract}));
	else
	{
		const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
		const page=api("runs/"+lane.run+"/artifacts?per_page=100");assert.deepEqual([page.total_count,page.artifacts.length],[1,1]);
		const a=api("artifacts/"+page.artifacts[0].id);checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
		const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));checkUploadEvent(events,a);
		const tool=(name,re)=>{const hits=events.map(e=>/^([a-f0-9]{64}) {2}(.+)$/u.exec(e)).filter(m=>m&&re.test(m[2]));assert.equal(hits.length,1,name);return hits[0][1];};
		const tools={node: tool("node",/\/bin\/node$/u),chromium: tool("chromium",/\/(chrome|chromium)$/u),php: tool("php",/^\/usr\/bin\/php$/u),composer: tool("composer",/^\/usr\/bin\/composer$/u),hostLock: tool("host lock",/^build\/php-wasm-host\/package-lock\.json$/u)};
		await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
			const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw);assert.equal(canonicalJson(c),raw.toString());
			assert.deepEqual(c,{candidate,verifier: lane.verifier,suite,test: inputs[testPath],rows: c.rows,...repair?{captures: c.captures}:{}});assert.deepEqual(c.rows.map(r=>r.path),routes);
			if(repair)
{
				checkRecursiveZendBuilds(c.captures,c.rows);
				assert.deepEqual(events.filter(e=>/^Recursive Zend (first|second) author calls /u.test(e)),c.captures.map(t=>"Recursive Zend "+t.pass+" author calls "+hash(t.builds)));
				for(const {builds} of c.captures)for(const b of builds)assert.equal(b.config,sha256(canonicalJson(authors[b.route].cfg)));
}
			assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+sha256(raw)]);
			const originals={},expected=["comparison.json"],installs={};
			const engine=install?await (await import("./lib/successor-php-wasm-install.mjs")).corpusPhpEngine(enginePath):null;
			for(const pass of ["first","second"])
{
				assert.deepEqual(await checkZendRecursiveBuild(join(root,pass),suite),c.rows);
				const pre=pass+"/",report=await read(pre+"report.json"),observed=JSON.parse(report).observations;
				originals[pass]={report: sha256(report),tap: sha256(await read(pre+"run.tap")),deployments: {}};expected.push(pre+"report.json",pre+"run.tap");
				for(const [i,row] of c.rows.entries())
{
					const route=row.path,prefix=pre+route+"/",review=route==="reviewed-ir",r=observed[i],author=authors[route],{model,receipt,metadata}=r;
					assert.equal(row.tree,trees[route]);assert.deepEqual(r.producerSources,author.sources);assert.equal(row.source,identity(docs.source).sha256);assert.equal(row.sources.consumer,consumer);
					assert.deepEqual(row.contract,contract);assert.equal(row.browser.executable,tools.chromium);
					assert.deepEqual(JSON.parse(await read(prefix+"lean-bridge.exports.json")),author.cfg);if(review)assert.equal((await read(prefix+"reviewed.binding-ir.json")).toString(),canonicalJson(ir));
					assert.deepEqual(model,createCompiledPhpWasmModel({metadata,component: model.component,sourceIdentity: receipt.sourceIdentity}));
					assert.deepEqual(model.sourceIdentity.modules.filter(x=>x.module==="Structured").map(x=>x.source.sha256),[row.source]);
					if(review)assert.equal(model.sourceIdentity.reviewedBindingIr.source,canonicalJson(ir));
					const adapters=generateCompiledPhpWasmLeanAdapters(model),graph=generateCompiledPhpWasmGraph(model,adapters);
					assert.deepEqual(r.generatedManifest,graph.manifest);assert.deepEqual(receipt.copiedGraph,graph.receipt);
					const npm=r.installedFiles["node_modules/"+row.packages.component.name],composer=r.installedFiles["vendor/"+row.packages.api.name];
					for(const [f,b] of Object.entries({...graph.files,"component.h": adapters.header,"generated.lean": adapters.leanSource,"binding-ir.json": canonicalJson(model.bindingIr),"metadata.json": canonicalJson(metadata)}))
{
						assert.deepEqual(npm["compiled/"+f],identity(b),f);if(f.startsWith("src/")&&f.endsWith(".php"))assert.deepEqual(composer[f],identity(b),f);
}
					originals[pass].deployments[route]=sha256(await read(prefix+"deployment.json"));
					if(install&&pass==="first")
{
						const {installRecursiveZendClient}=await import("./lib/repaired-zend-recursive-installs.mjs");
						installs[route]=await installRecursiveZendClient(join(root,pass,route),row,engine,load,await phpWasmRecursiveCallableConsumer(),docs.example.source,r.generatedManifest.extension);
}
					expected.push(...["model.json","php-wasm-package-set.json","lean-bridge.exports.json","deployment.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...review?["reviewed.binding-ir.json"]:[],...Object.values(row.packages).map(p=>"handoff/"+p.archive.path)].map(f=>prefix+f));
}
}
			assert.deepEqual(await nativeArtifactPaths(root),expected.sort());clean();
			const compact=canonicalJson({...c,schemaVersion: 1,scope: repair?"repaired-recursive-zend-producer":"installed-recursive-php-wasm-node-and-chromium",inputs,trees,originals,tools,comparison: sha256(raw),log: sha256(log),hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
			if(install)
{
				if(!repair)assert.equal(sha256(compact),"6ab552286a4e2685d6e73af1f297aeaed878611d94971d739b9d814755cf319e");
				const raw=canonicalJson({...JSON.parse(compact),scope: repair?"repaired-installed-recursive-zend":"historical-recursive-zend-installer-control",installs});
				await writeFile(out,raw,{flag: "wx"});console.log("Verified installed recursive Zend applications: "+sha256(raw));
}else await writeFile(out,compact,{flag: "wx"});console.log("Verified original recursive Zend upload: "+sha256(compact));
		});
	}
}finally
{process.chdir(prev);await rm(work,{recursive: true});}

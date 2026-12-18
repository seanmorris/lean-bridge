/** @file Authenticate original hosted uploads and reconstruct the two releases without executing downloaded code. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {inspectZendWorkerArchive,zendWorkerCallerPins} from "./lib/candidate-zend-worker-archive.mjs";
import {exerciseZendWorkerPair,zendWorkerOutputs,zendWorkerDeployInputs} from "./lib/candidate-zend-worker-deploy.mjs";
import {zendNpmPackages} from "./lib/candidate-zend-npm-install.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
import {guardedZendLoader} from "./lib/stock-zend-browser-loader.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkZendWorkerBuilds,zendWorkerControl} from "./lib/repaired-zend-worker-builds.mjs";
const args=process.argv.slice(2),freeze=args[0]==="--freeze-review",repair=args[0]==="--repair",install=repair||args[0]==="--install-control";
if(freeze||install)args.shift();
const originalRun=repair?Number(args.shift()):48324889526,originalJob=repair?Number(args.shift()):148377163382;
assert.ok([originalRun,originalJob].every(n=>Number.isSafeInteger(n)&&n>0));
const product=repair?workshopPackageProduct:corpusCandidate,hostArchive=install?await realpath(args.shift()):null;
const [checkout,out,...extra]=args;assert.ok(checkout && out && !extra.length);
const output=resolve(out),cwd=await realpath(checkout);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",product+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=guardedZendLoader(p=>import(pathToFileURL(join(cwd,p)).href),get);
const {prepareZendAuthorProject}=await load("tests/helpers/php-wasm-zend-project.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const lane={
	tag: repair?"repaired-zend-workers":"zend-workers"
	, verifier: repair?"c588d59e27321ce58b7935d70d58658fce4d87e9":"403e6791656aed7d1ce25cff8721821aba223a97"
	, run: originalRun
	, job: originalJob
	, artifactStem: "zend-workers"
	, artifactProduct: product
	, workflow: "candidate-zend-workers.yml"
	, title: "Run the Zend worker pair in Node and Chromium"
	, setup: ["Check out verifier","Check out the immutable candidate",...repair?["Check out pinned Lean sources without fetching their history"]:[],"Check author sources and install the exact PHP interpreter","Build the pinned pthread SDK"]
	, execution: "Build independently twice and run the original and by-name installed PHP callers"};
const passes=["first","second"],routes=["ordinary","reviewed"],fixture="tests/fixtures/php-wasm-task-owner/",hash=x=>sha256(canonicalJson(x));
const caller=zendWorkerCallerPins(get),sources=Object.fromEntries([
	...Object.keys(caller).map(p=>fixture+p),fixture+"ZendMembers.lean"
	, ...["php-wasm-zend-packages","php-wasm-task-installed","php-wasm-task-browser","php-wasm-zend-project","javascript-wasm-installed-browser"].map(x=>"tests/helpers/"+x+".mjs")
	, "tests/fixtures/php-host-tasks/Workshop.lean"
	, "tests/fixtures/php-host-tasks/lean-bridge.exports.json"
	, "tests/fixtures/c-host-closures/Closures.lean"].map(p=>[p,sha256(get(p))]));
const engine={version: "0.1.0",integrity: "sha512-8mqAUqYugBMT6YR8RC/5K2juvm31zO+KPdWI1Aij6KqFroCoDYSq2tLWTuIpJKx6Nq8o6gnI2jq5yjo3tK62hw=="};
const {uploads,pins,events,log}=namedCandidateUploads(lane,["control",...passes],k=>k==="control"?"Retain Zend worker control and application observations":"Retain "+k+" Zend worker release handoffs");
const json=async path=>{const bytes=await readFile(path),v=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(v));return v;};
const {comparison,rows,taps,captures}=await withBoundedCandidateArchive(uploads.control,null,16,async d=>{
	assert.deepEqual(await nativeArtifactPaths(d),["comparison.json","first.json","first.tap","second.json","second.tap"]);
	const rows=await json(join(d,"first.json"));assert.deepEqual(rows,await json(join(d,"second.json")));
	const c=await json(join(d,"comparison.json"));assert.deepEqual(c,{candidate: product,verifier: lane.verifier,sources,engine,evidence: hash(rows),...repair?{captures: c.captures}:{}});
	if(repair)
{checkZendWorkerBuilds(c.captures,rows);assert.deepEqual(events.filter(l=>/^Zend (first|second) installed CLI build calls /u.test(l)),c.captures.map(p=>"Zend "+p.pass+" installed CLI build calls "+hash(p.builds)));}
	const taps={};for(const pass of passes)
{
		const tap=await readFile(join(d,pass+".tap"),"utf8");checkCorpusTap(tap,"installed PHP-Wasm packages bind PHP classes on both author routes");
		for(const s of Object.values(zendWorkerOutputs))assert.equal(tap.split("\n").filter(x=>x==="# "+s).length,2);
		taps[pass]=sha256(tap);
}
	assert.deepEqual(events.filter(x=>/^(first|second): both Zend author|^Zend worker clean builds,/u.test(x)),
		[...passes.map(p=>p+": both Zend author routes and the independent peer passed before and after relocation"),"Zend worker clean builds, original clients and by-name offline deployments agree: "+c.evidence]);
	return {comparison: hash(c),rows,taps,captures: c.captures};
});
const installed={},interpreter=install?await corpusPhpEngine(hostArchive):null,historical=repair?await zendWorkerControl():null;
let first,frozen;
for(const pass of passes)
{
	const facts=await withBoundedCandidateArchive(uploads[pass],null,32,async d=>{
		const results={},paths=[];
		for(const route of ["ordinary","peer","reviewed"])
{
			const dir=join(d,route),p=await inspectZendWorkerArchive(dir,route),r=rows[route];
			const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
			for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(k=>k.artifacts.map(a=>a.path))])paths.push(route+"/"+f);
			assert.deepEqual(r.packages,receipt.packages.map(({role,name,artifacts})=>({role,name,sha256: artifacts[0].sha256})));
			assert.deepEqual([r.ir,r.receipt,r.identity],[p.ir,p.receipt,{tree: p.tree,config: p.config,hosts: p.hosts}]);
			if(repair)
{
				const old=historical.old.archives[route],b=captures.find(x=>x.pass===pass).builds.find(x=>x.route===route);
				assert.deepEqual([b.runtime,b.binding],[p.runtime,p.binding]);
				for(const k of ["ir","review","hosts","tree","config","binding","sites"])assert.deepEqual(p[k],old[k]);
}
			const obj=await zendWorkerDeployInputs(join(d,route==="peer"?"ordinary":route),join(d,"peer")),npm=zendNpmPackages(obj.npm);
			const application=npm.find(x=>x.name==="@example/php-workshop");
			const root=await mkdtemp(join(tmpdir(),"zend-replay-source-"));try
{
				const {project,configPath,cfg}=await prepareZendAuthorProject(root,route==="peer"?"sidekick":"workshop",true,false);
				if(route==="reviewed")
{
					delete cfg.exports;await writeFile(configPath,canonicalJson(cfg));
					const review=application.files.get("metadata/review.binding-ir.json");assert.equal(sha256(review),results.ordinary.ir);
					if(frozen)assert.deepEqual(review,frozen);else frozen=Buffer.from(review);
					await writeFile(join(project,"workshop.binding-ir.json"),review);
}
				assert.deepEqual([(await inspectLeanProject(project)).sourceTreeSha256,sha256(await readFile(configPath)),sha256(await readFile(join(project,cfg.hostImports)))],[p.tree,p.config,p.hosts]);
}finally
{await rm(root,{recursive: true});}
			results[route]=p;
			if(route==="peer")continue;
			assert.deepEqual(r.original,{
				route
				, sources: Object.fromEntries(["zend-installed.php","zend-functions.php","installed.mjs","installed-realms.mjs"].map(k=>[k,caller[k]]))
				, executions: zendWorkerOutputs
				, packages: ["peer",route].map(k=>({route: k,receipt: rows[k].receipt,packages: rows[k].packages}))});
			const direct={},packages={};for(const pkg of npm)
{
				if(pkg.name!=="@lean-bridge/runtime")direct[pkg.name]=pkg.version;
				const files=sha256(JSON.stringify([...pkg.files.keys()].sort().map(k=>[k,sha256(pkg.files.get(k))])));
				packages[pkg.name]={archive: pkg.sha256,version: pkg.version,integrity: pkg.integrity,dependencies: pkg.manifest.dependencies??{},files};
}
			const composer={direct: {},packages: {"brick/math": {version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"}}};
			for(const pkg of obj.composer)
{composer.direct[pkg.name]=pkg.version;composer.packages[pkg.name]={version: pkg.version,shasum: createHash("sha1").update(pkg.bytes).digest("hex")};}
			assert.deepEqual(r.consumer,{installed: {npm: {direct,packages},composer},runs: {installed: zendWorkerOutputs,relocated: zendWorkerOutputs}});
			if(install&&pass==="first")
{
				const independent=await exerciseZendWorkerPair({primary: dir,peer: join(d,"peer"),load,candidate: cwd,engine: interpreter});
				const {npm: fresh,composer: actual}=independent.installed;
				assert.deepEqual([actual,independent.runs],[composer,r.consumer.runs]);assert.deepEqual(fresh.direct,{...direct,"php-wasm": "0.1.0"});
				const inventory=sha256(JSON.stringify([...interpreter.files].sort(([a],[b])=>a<b?-1:a>b?1:0)));
				assert.deepEqual(fresh.packages,{...packages,"php-wasm": {version: "0.1.0",archive: interpreter.sha256,integrity: interpreter.integrity,dependencies: {},files: inventory}});
				installed[route]=independent;
}
}
		assert.deepEqual(await nativeArtifactPaths(d),paths.sort());return results;
	});
	if(first)assert.deepEqual(first,facts);else first=facts;
	console.log("Verified "+pass+" original Zend release set and both compiler-free deployments");
}
assert.deepEqual(first.ordinary.ir,first.reviewed.ir);assert.notEqual(first.ordinary.tree,first.reviewed.tree);
assert.equal(new Set(Object.values(first).map(x=>x.runtime)).size,1);
assert.notEqual(first.ordinary.identity,first.peer.identity);
const record={
	schemaVersion: 1
	, scope: "installed-zend-worker-pair"
	, candidate: product
	, verifier: lane.verifier
	, sources
	, engine
	, comparison
	, taps
	, archives: first
	, applications: Object.fromEntries(routes.map(r=>[r,rows[r].consumer]))
	, hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins}
	, log: sha256(log)};
const receipt=canonicalJson(record);
if(freeze)
{
	assert.equal(sha256(receipt),"e3c9b8ac504aaabb75957859a63838693cb14b109683506cd91ea50a59519043");
	assert.equal(sha256(frozen),first.reviewed.review);await writeFile(output,frozen,{flag: "wx"});
}else if(install)
{
	if(!repair)assert.equal(sha256(receipt),"e3c9b8ac504aaabb75957859a63838693cb14b109683506cd91ea50a59519043");
	const raw=canonicalJson({...record,scope: repair?"repaired-installed-zend-workers":"historical-zend-worker-installer-control",installed,...repair?{captures,rows}:{}});
	await writeFile(output,raw,{flag: "wx"});console.log("Verified independent installations: "+sha256(raw));
}else await writeFile(output,receipt,{flag: "wx"});
console.log("Verified Zend worker originals: "+sha256(receipt));

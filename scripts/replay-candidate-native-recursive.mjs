/** @file Authenticate recursive C/C++ results from the original archives, paired downstream processes and both independent Lean builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readOwnedPerlCallbackVariantTar as unpack} from "../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {checkNativeRecursiveBuild,nativeRecursiveSuite as suite} from "./lib/candidate-native-recursive-build.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {portableRecursiveContract,recursivePortableReview} from "./lib/candidate-portable-recursive.mjs";

const [checkout,dest,saved,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&!rest.length);
const cwd=await realpath(checkout),out=resolve(dest),zip=saved&&await realpath(saved);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p))),blob=f=>git("show",candidate+":"+f);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const hash=v=>sha256(canonicalJson(v)),parse=b=>{const v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {nativeRecursiveCallableSource,nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports: exports,nativeRecursiveCallableArities: arities}=await load("tests/helpers/native-recursive-callable-fixture.mjs");
const {recursiveCallableCConsumer}=await load("tests/helpers/c-recursive-callable-fixture.mjs"),{recursiveCallableCppConsumer}=await load("tests/helpers/cpp-recursive-callable-fixture.mjs");
const sources={c: recursiveCallableCConsumer(),cpp: await recursiveCallableCppConsumer()},src=await nativeRecursiveCallableSource(),reviewed=nativeRecursiveCallableReviewedIr();
assert.equal(hash(reviewed),recursivePortableReview);const contract=portableRecursiveContract(reviewed);
const fixture="tests/fixtures/onboarding/structured-callables/",base=blob(fixture+"Structured.lean").toString();
assert.equal(base.split("end Structured").length,2);assert.equal(src,base.replace("end Structured",blob("tests/fixtures/structured-callable-consumers/wit-aliases.lean").toString()+"\nend Structured"));
const routes=["ordinary-source","reviewed-ir"],hosts=["c","cpp"],authors={},scratch=await mkdtemp(join(tmpdir(),"lb-c-family-recursive-authors-"));
try
{
	for(const route of routes)
	{
		const r=join(scratch,route),review=route==="reviewed-ir";await mkdir(r);
		const cfg={schemaVersion: 1,modules: ["Structured"],targets: Object.fromEntries(hosts.map(h=>[h,{name: "structured",version: "1.0.0"}])),...review?{}:{exports,arities}};
		for(const f of ["lean-toolchain","lakefile.toml","package.json"])await writeFile(join(r,f),blob(fixture+f),{flag: "wx"});
		await writeFile(join(r,"Structured.lean"),src,{flag: "wx"});await writeFile(join(r,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(review)await writeFile(join(r,"structured.binding-ir.json"),canonicalJson(reviewed),{flag: "wx"});
		authors[route]={tree: (await inspectLeanProject(r)).sourceTreeSha256,cfg};
	}
}finally
{await rm(scratch,{recursive: true});}
assert.notEqual(authors[routes[0]].tree,authors[routes[1]].tree);
const sourceHashes=Object.fromEntries(hosts.map(h=>[h,sha256(sources[h])])),trees=Object.fromEntries(routes.map(r=>[r,authors[r].tree]));
if(dest==="--preflight")
{console.log(JSON.stringify({trees,sourceHashes,contract}));process.exit(0);}
const lane={
	verifier: "1815812c01aebebae57d866f8144ead8fcbc2cb9"
	, run: 48242569201
	, job: 148092992274
	, host: "native"
	, only: "native-recursive"
	, tag: "native-recursive"
	, workflow: "candidate-native-recursive.yml"
	, title: "Installed recursive C and C++ callbacks and alias controls"
	, requireSuccess: true
	, maxMiB: 285
	, setup: ["Check out the verifier","Check out the immutable candidate","Install the pinned Lean toolchain and native compilers","Verify both native callers and the original installed-test selector"]
	, execution: "Build both C and C++ authors twice and exercise the installed callers"
	, uploadStep: "Retain first and second original recursive installs"};
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);
const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(list.total_count,1);assert.equal(list.artifacts.length,1);
const a=api("artifacts/"+list.artifacts[0].id);assert.equal(a.id,list.artifacts[0].id);checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=parse(raw),expected=["comparison.json"],originals={};
	assert.deepEqual(c,{candidate,verifier: lane.verifier,suite,test: sha256(blob("tests/"+suite+".test.mjs")),rows: c.rows});
	assert.deepEqual(events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+sha256(raw)]);
	assert.deepEqual(c.rows.map(r=>[r.path,r.profile]),routes.flatMap(r=>hosts.map(h=>[r,h])));
	for(const pass of ["first","second"])
{
		const start=pass+"/",dir=join(root,pass);assert.deepEqual(await checkNativeRecursiveBuild(dir,suite,pass==="second"?join(root,"first"):null),c.rows);
		originals[pass]={report: sha256(await read(start+"report.json")),tap: sha256(await read(start+"run.tap")),runs: {}};
		expected.push(start+"report.json",start+"run.tap");
		for(const route of routes)
{
			const pre=start+route+"/",r=authors[route],review=route==="reviewed-ir",mb=await read(pre+"model.json"),m=parse(mb);
			assert.deepEqual(parse(await read(pre+"lean-bridge.exports.json")),r.cfg);assert.equal(m.sourceIdentity.sourceTreeSha256,r.tree);
			assert.deepEqual(m.sourceIdentity.modules.filter(x=>x.module==="Structured").map(x=>x.source.sha256),[sha256(src)]);
			assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,review?canonicalJson(reviewed):null);
			if(review)assert.deepEqual(parse(await read(pre+"structured.binding-ir.json")),reviewed);assert.deepEqual(portableRecursiveContract(m.bindingIr),contract);
			expected.push(...["model.json","lean-bridge.exports.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...review?["structured.binding-ir.json"]:[]].map(n=>pre+n));
			const combinedLibraries={};
			for(const row of c.rows.filter(v=>v.path===route))
{
				const h=row.profile,key=h+"-relocation.json",caller=h+"-caller."+h;expected.push(pre+key,pre+caller);
				const tb=await read(pre+key),trace=parse(tb);originals[pass].runs[route+"/"+h]=sha256(tb);
				assert.equal((await read(pre+caller)).toString(),sources[h]);assert.equal(row.source,sourceHashes[h]);assert.deepEqual(row.contract,contract);
				if(pass==="second")continue;
				const path=row.archive.path;expected.push(pre+"handoff/"+path);
				const archive=await read(pre+"handoff/"+path);assert.equal(sha256(archive),row.archive.sha256);
				const files=unpack(archive,path.slice("archives/".length,-".tar.gz".length)),manifest=files.get("lean-bridge-package.json"),p=JSON.parse(manifest);
				assert.deepEqual([sha256(manifest),hash(p.files),p.runtimeIdentity,p.bindingIrSha256,p.ecosystem,p.glibcMinimumVersion,p.kind,p.profile],[row.manifest,row.files,row.runtime,row.binding,h,"2.38","lean-bridge-native-c-package","native-library-v1"]);
				assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(p.files)].sort());
				for(const [k,v] of Object.entries(p.files))
{const b=files.get(k);assert.deepEqual({sha256: sha256(b),bytes: b.length},v);}
				const embedded=k=>files.get("share/lean-bridge/"+k);assert.deepEqual(embedded("component/model.json"),mb);assert.deepEqual(JSON.parse(embedded("component/binding-ir.json")),m.bindingIr);
				assert.equal(sha256(embedded("runtime.json")),row.runtime);
				for(const [k,d] of [["component/native-component.json",p.componentReceiptSha256],["native-c-adapter.json",p.adapterReceiptSha256]])assert.equal(hash(JSON.parse(embedded(k))),d);
				const header=files.get("include/structured."+(h==="c"?"h":"hpp"));assert.equal(sha256(header),row.header);
				for(const fn of ["call_recursive","call_nested_alias","call_nested_plain"])assert.ok(header.includes(fn),fn);
				for(const n of trace.runs[0].libraries)
{const b=files.get("lib/"+n);assert.equal(b.readUInt32BE(0),0x7f454c46);assert.equal(sha256(b),row.libraries[n]);}
				for(const [n,hash] of Object.entries(row.libraries))
{const b=files.get("lib/"+n);if(b)
{assert.equal(b.readUInt32BE(0),0x7f454c46);assert.equal(sha256(b),hash);combinedLibraries[n]=hash;}}
}
			if(pass==="first")assert.deepEqual(combinedLibraries,c.rows.find(x=>x.path===route).libraries);
}
}
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());clean();
	const compact=canonicalJson({...c,schemaVersion: 1,scope: "installed-native-recursive-and-nested-alias",sources: sourceHashes,trees,originals,comparison: sha256(raw),log: sha256(log),hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
	await writeFile(out,compact,{flag: "wx"});console.log("Verified original recursive C and C++ archive: "+sha256(compact));
});

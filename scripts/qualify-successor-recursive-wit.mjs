/** @file Build unchanged recursive WIT projects twice and exercise the stock SDK with the pinned relocation test. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,open,readFile,readdir,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {witRecursiveTitle,witRecursivePrograms,witRecursiveTyped} from "./lib/candidate-wit-recursive-build.mjs";
import {inspectRecursiveWitBuild,recursiveWitHarness as kit,recursiveWitOverlay as overlay,recursiveWitProduct,recursiveWitReference,recursiveWitTest as test} from "./lib/successor-wit-recursive-sdk.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRecursiveWitBuilds} from "./lib/repaired-recursive-wit-builds.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,harness,dest,...extra]=args,product=repair?workshopPackageProduct:recursiveWitProduct;assert.ok(dest&&!extra.length);
const p=await realpath(checkout),h=await realpath(harness),preflight=dest==="--preflight",out=resolve(dest),temp=tmpdir();
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),url=f=>JSON.stringify(pathToFileURL(f).href);
const verifier=git(fileURLToPath(new URL("..",import.meta.url)),"rev-parse","HEAD").toString().trim(),ref=await recursiveWitReference();
const clean=()=>{for(const [d,id] of [[p,product],[h,repair&&h===p?product:kit]])
{assert.equal(git(d,"rev-parse","HEAD").toString().trim(),id);assert.equal(git(d,"status","--porcelain","--untracked-files=no").length,0);}};
clean();for(const t of ["src","schema","tests/fixtures"])assert.deepEqual(git(p,"rev-parse","HEAD:"+t),git(h,"rev-parse",kit+":"+t));
const hashes=Object.fromEntries(overlay.map(f=>[f,sha256(git(h,"show",kit+":"+f))])),source=git(p,"show",product+":"+test);
const roots=[],passes={},captures=[];process.chdir(p);
const fixture=await import(pathToFileURL(join(p,"tests/helpers/native-recursive-callable-fixture.mjs")));
const {witRecursiveCallableDocumentation}=await import(pathToFileURL(join(p,"tests/helpers/wit-recursive-callable-docs.mjs")));
const typed=git(p,"show",product+":"+witRecursiveTyped).toString();
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	const scratch=await mkdtemp(join(temp,"recursive-wit-")),folder=join(out,pass),work=join(scratch,"tmp");roots.push(sha256(scratch));
	try
	{
		await mkdir(join(scratch,"tests/helpers"),{recursive: true});await mkdir(join(scratch,"src/build"),{recursive: true});await mkdir(work);
		for(const k of ["schema","scripts","config","package.json","tests/fixtures"])await symlink(join(p,k),join(scratch,k));
		for(const k of ["docs/publish/wit-wasi.md","docs/consume/wit-wasi.md"])
		{await mkdir(dirname(join(scratch,k)),{recursive: true});await writeFile(join(scratch,k),git(p,"show",product+":"+k),{flag: "wx"});}
		process.chdir(scratch);
		const docs=await witRecursiveCallableDocumentation(),{contract,programs}=witRecursivePrograms(fixture.nativeRecursiveCallableReviewedIr(),typed,docs);
		for(const prior of ref)assert.deepEqual([sha256(docs.source),contract,programs],[prior.source,prior.contract,prior.programs]);
		for(const k of await readdir(join(p,"src")))if(k!=="build")await symlink(join(p,"src",k),join(scratch,"src",k));
		for(const k of await readdir(join(p,"src/build")))if(k!=="canonical-build.mjs")await symlink(join(p,"src/build",k),join(scratch,"src/build",k));
		const canonical="src/build/canonical-build.mjs",capture=join(scratch,"captures");if(repair)await mkdir(capture);
		await writeFile(join(scratch,canonical),'import {buildCanonicalProject as build} from '+url(join(p,canonical))+'; '+(repair?'import {observeRecursiveWitBuild} from '+JSON.stringify(new URL("./lib/repaired-recursive-wit-builds.mjs",import.meta.url).href)+'; export const buildCanonicalProject=o=>observeRecursiveWitBuild(build,o,'+JSON.stringify(capture)+');':'export const buildCanonicalProject=o=>build({...o,cache:{policy:"off",directory:null}});'));
		for(const k of await readdir(join(p,"tests/helpers")))
		{
			const path="tests/helpers/"+k;if(!overlay.includes(path)&&k!=="package-set.mjs")await symlink(join(p,path),join(scratch,path));
		}
		for(const file of overlay)await writeFile(join(scratch,file),git(h,"show",kit+":"+file),{flag: "wx"});
		const hand="tests/helpers/package-set.mjs";await writeFile(join(scratch,hand),[
			'import {copyPackageSetHandoff as copy,retainPackageSetEvidence as retain} from '+url(join(p,hand))+';'
			, 'import {observeJvmHandoff} from '+JSON.stringify(new URL("./lib/candidate-handoff-observer.mjs",import.meta.url).href)+';'
			, 'export async function copyPackageSetHandoff(source,hand){const r=await copy(source,hand);await observeJvmHandoff(source,hand,'+JSON.stringify(folder)+',retain);return r;}'
		].join("\n"));
		await writeFile(join(scratch,test),source,{flag: "wx"});
		const env={...process.env,TMPDIR: work,LEAN_BRIDGE_WIT_RECURSIVE_CALLABLE_INSTALLED_TEST: preflight?"0":"1"};
		if(preflight)
		{
			execFileSync(process.execPath,["--input-type=module","-e",'await import("./tests/helpers/wit-recursive-callable-packages.mjs")'],{cwd: scratch,env});
			console.log("Verified recursive WIT stock fixture, both author contracts and four unchanged callers");continue;
		}
		await mkdir(folder);const tap=join(folder,"run.tap"),log=await open(tap,"wx");
		console.log("Recursive WIT",pass,"started",roots.at(-1));
		try
		{execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+witRecursiveTitle+"$",test],{cwd: scratch,env,stdio: ["ignore",log.fd,log.fd]});}
		catch(error)
		{console.error((await readFile(tap,"utf8")).slice(-6000));throw error;}
		finally
		{await log.close();}
		await copyFile(join(scratch,"build/recursive-callables/wit-packages.json"),join(folder,"report.json"));
		const rows=await inspectRecursiveWitBuild(folder);passes[pass]=rows;clean();
		if(repair)
		{
			assert.deepEqual((await readdir(capture)).sort(),["ordinary-source.json","reviewed-ir.json"]);
			const builds=await Promise.all(rows.map(async r=>JSON.parse(await readFile(join(capture,r.path+".json")))));
			captures.push({pass,builds});console.log("Recursive WIT",pass,"calls",sha256(canonicalJson(builds)));
		}
		if(pass==="second")
		{
			assert.deepEqual(rows,passes.first,"Independent builds or downstream executions differed");
			for(const r of rows)await rm(join(folder,r.path,"handoff/archives",basename(r.archive.path)));
		}
		console.log("Recursive WIT",pass,"verified",sha256(canonicalJson(rows)));
	}
	finally
	{process.chdir(p);await rm(scratch,{recursive: true,force: true});}
}
if(!preflight)
{
	assert.equal(new Set(roots).size,2);assert.equal(new Set(passes.first.map(r=>r.archive.sha256)).size,2);
	if(repair)checkRecursiveWitBuilds(captures,passes.first);
	const bytes=canonicalJson({product,harness: kit,verifier,test: sha256(source),hashes,roots,rows: passes.first,...repair?{captures}:{}});
	await writeFile(join(out,"comparison.json"),bytes,{flag: "wx"});console.log("Recursive WIT paired",sha256(bytes));
}

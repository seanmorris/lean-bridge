/** @file Run two candidate Ruby worker builds and their original relocated gem clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {join,relative,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRubyWorkerBuilds} from "./lib/repaired-ruby-worker-builds.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkRubyWorkerSources,checkRubyWorkerTap,checkRubyWorkerObservations,readRubyWorkerPackage,rubyWorkerRoutes} from "./lib/candidate-ruby-worker-evidence.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,destination,...extra]=args,product=repair?workshopPackageProduct:corpusCandidate;
assert.ok(checkout && destination && !extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};
clean();
const inputs=await checkRubyWorkerSources(async path=>{
	const data=await readFile(join(cwd,path));
	assert.deepEqual(data,git("show",product+":"+path));return data;
});
if(destination==="--preflight")
{
	console.log("Verified 14 exact candidate Ruby authoring, build and installed-caller inputs.");
	process.exit(0);
}
assert.equal(process.env.GITHUB_ACTIONS,"true");
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const out=resolve(destination);
assert.ok(relative(cwd,out).startsWith("../") && relative(out,cwd).startsWith("../"));
await mkdir(out);
const metadata=join(out,"observations");await mkdir(metadata);
const {retainPackageSetEvidence}=await import(pathToFileURL(join(cwd,"tests/helpers/package-set.mjs")).href);
const {LEAN_BRIDGE_RUBY: ruby,LEAN_BRIDGE_LEAN_PREFIX: lean}=process.env;
assert.ok(ruby?.startsWith("/") && lean?.startsWith("/"));
assert.equal(execFileSync(ruby,["--disable-gems","-e",'print RUBY_ENGINE, " ", RUBY_VERSION']).toString(),"ruby 3.3.12");
const trials=[],captures=[],hook=fileURLToPath(new URL("./observe-ruby-worker-build.mjs",import.meta.url));
for(const pass of ["first","second"])
{
	const scratch=await mkdtemp(join(out,"ruby-"+pass+"-")),home=join(scratch,"home"),tmp=join(scratch,"tmp");
	const builds=join(scratch,"builds"),folder=join(metadata,pass);
	for(const dir of [home,tmp,builds,folder]) await mkdir(dir);
	const env={...process.env,HOME: home,TMPDIR: tmp,XDG_CACHE_HOME: join(home,"cache"),GIT_CONFIG_NOSYSTEM: "1"};
	const gemEnv=["GEM_HOME","GEM_PATH","GEMRC","RUBYOPT","RUBYLIB","BUNDLE_GEMFILE","BUNDLE_PATH","RUBYGEMS_GEMDEPS"];
	const workerEnv=["LEAN_BRIDGE_RUBY_POSITIONS_OUTPUT","LEAN_BRIDGE_RUBY_HOST_TASK_REPLAY","LEAN_BRIDGE_RUBY_HOST_TASK_OUTPUT"];
	for(const v of [...gemEnv,...workerEnv]) delete env[v];
	const capture=join(scratch,"cli-observations");if(repair)
	{await mkdir(capture);env.LEAN_BRIDGE_CACHE="off";env.LEAN_BRIDGE_RUBY_WORKER_CAPTURES=capture;}
	const run=(file,vars)=>{
		try
		{
			return execFileSync(process.execPath,[...repair&&file==="ruby-host-workers"?["--import",hook]:[],"--test","--test-reporter=tap","--test-concurrency=1","tests/helpers/"+file+".mjs"],
				{cwd,env: {...env,...vars},maxBuffer: 12<<20,timeout: 65*60_000});
		} catch(e)
		{
			console.error(String(e.stdout??"").slice(-10000));throw e;
		}
	};
	console.log("ruby/"+pass+": building and installing independent ordinary, reviewed and peer gems");
	const tap=run("ruby-host-workers",{LEAN_BRIDGE_RUBY_HOST_TASK_OUTPUT: builds});
	const roots=await readdir(builds);assert.equal(roots.length,1);assert.match(roots[0],/^ruby-host-workers-[a-zA-Z0-9]+$/u);
	const root=join(builds,roots[0]);
	for(const removed of ["author","peer-author"]) await assert.rejects(lstat(join(root,removed)),{code: "ENOENT"});
	const pos=run("ruby-host-object-positions",{LEAN_BRIDGE_RUBY_HOST_TASK_REPLAY: root,LEAN_BRIDGE_RUBY_POSITIONS_OUTPUT: folder});
	const releases={};
	for(const route of rubyWorkerRoutes)
	{
		const dir=join(root,route);
		releases[route]=await readRubyWorkerPackage(dir,route);
		await copyFile(join(dir,"package-set-receipt.json"),join(folder,route+"-receipt.json"));
		if(pass==="first")
		{
			const handoff=join(out,route);
			const kept=await retainPackageSetEvidence(dir,handoff);
			assert.equal(kept.receiptSha256,releases[route].receiptSha256);
			for(const f of ["binding-ir.json","host-export-evidence.json"]) await copyFile(join(dir,f),join(handoff,f));
		}
	}
	checkRubyWorkerTap(tap,"build",releases);checkRubyWorkerTap(pos,"positions",releases);
	const observations={};
	for(const route of ["ordinary","reviewed"])
	{
		const positions=JSON.parse(await readFile(join(folder,route+".json")));
		const errors=JSON.parse(await readFile(join(root,route+".error-policy.json")));
		checkRubyWorkerObservations(route,releases,positions,errors,inputs);
		await copyFile(join(root,route+".error-policy.json"),join(folder,route+".error-policy.json"));
		observations[route]={positions,errors};
	}
	assert.equal(new Set(Object.values(releases).map(r=>r.archive.sha256)).size,3);
	const result={releases,observations};
	if(pass==="second") assert.deepEqual(result,trials[0],"Two cleanly rebuilt gems or their installed behavior differ");
	trials.push(result);
	if(repair)
	{
		assert.deepEqual((await readdir(capture)).sort(),rubyWorkerRoutes.map(s=>s+".json").sort());
		const builds=await Promise.all(rubyWorkerRoutes.map(async r=>JSON.parse(await readFile(join(capture,r+".json")))));
		captures.push({pass,builds});console.log("Ruby worker CLI builds "+pass+" "+sha256(canonicalJson(builds)));
	}
	await writeFile(join(folder,"run.tap"),tap,{flag: "wx"});await writeFile(join(folder,"positions.tap"),pos,{flag: "wx"});
	console.log("ruby/"+pass+" verified "+sha256(canonicalJson(result)));
	await rm(scratch,{recursive: true});
}
clean();
if(repair)checkRubyWorkerBuilds(captures,trials[0].releases);
const comparison={schemaVersion: 1,candidate: product,verifier,inputs,trials,...repair?{captures}:{}};
await writeFile(join(metadata,"comparison.json"),canonicalJson(comparison),{flag: "wx"});
console.log("Verified two fresh Ruby worker trials: "+sha256(canonicalJson(comparison)));

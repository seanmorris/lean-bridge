/** @file Build worker wheels twice per CPython ABI; retain exact release bytes and both sets of observations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {basename,join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPythonWorkerBuilds} from "./lib/repaired-python-worker-builds.mjs";
import {runPythonWorkerClient} from "./lib/candidate-python-worker-client.mjs";
import {pythonWorkerInputs,pythonWorkerRoutes,readPythonWorkerPackage} from "./lib/candidate-python-worker-packages.mjs";
import {checkPythonWorkerTrials,pythonWorkerInstalled,pythonWorkerTap,pythonWorkerVersions} from "./lib/candidate-python-worker-trials.mjs";

const [checkout,dest,...args]=process.argv.slice(2),repair=args[0]==="--repair";assert.ok(checkout&&dest);assert.deepEqual(args,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:corpusCandidate,captures=[];
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd});
const clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};
clean();const inputs=await pythonWorkerInputs(async p=>{const raw=await readFile(join(cwd,p));assert.deepEqual(raw,git("show",product+":"+p));return raw;});
if(dest==="--preflight")
{console.log("Verified all 15 candidate Python worker project, builder and installed caller inputs.");process.exit(0);}
const out=resolve(dest);assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));
assert.equal(process.env.GITHUB_ACTIONS,"true");const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
await mkdir(out);const wheels=join(out,"wheels");await mkdir(wheels);const retained=new Map(),floors={},interpreters={};
const clientSha256=sha256(await readFile(new URL("../tests/fixtures/candidate-python-workers/public.py",import.meta.url)));
const programs=repair?Object.fromEntries(["consumer.py","peers.py"].map(n=>[n,git("show",product+":tests/fixtures/python-host-tasks/"+n)])):null;
const write=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
for(const [floor,version] of Object.entries(pythonWorkerVersions))
{
	const py=await realpath(process.env["PY"+floor]);assert.equal(execFileSync(py,["-I","-c","import platform;print(platform.python_version())"]).toString().trim(),version.join("."));
	interpreters[floor]={version: version.join("."),binary: sha256(await readFile(py))};
	const trials=[],base=join(out,floor);await mkdir(base);
	for(const pass of ["first","second"])
	{
		const scratch=await mkdtemp(join(out,"working-"+floor+"-"+pass+"-")),folder=join(base,pass);
		await mkdir(folder);
		try
		{
			const home=join(scratch,"home"),tmp=join(scratch,"tmp"),builds=join(scratch,"builds");
			for(const d of [home,tmp,builds])await mkdir(d);
			const isolated={HOME: home,TMPDIR: tmp,XDG_CACHE_HOME: join(home,"cache"),GIT_CONFIG_NOSYSTEM: "1"};
			const selected={LEAN_BRIDGE_HOST_OBJECT_TEST: "1",LEAN_BRIDGE_PYTHON: py,LEAN_BRIDGE_PYTHON_HOST_TASK_OUTPUT: builds};
			const env={...process.env,...isolated,...selected,CMAKE_BUILD_PARALLEL_LEVEL: "1",LEAN_NUM_THREADS: "1",MAKEFLAGS: "-j1"};
			for(const v of ["VIRTUAL_ENV","PYTHONPATH","PYTHONHOME","PIP_TARGET","PIP_PREFIX"])delete env[v];
			const observe=join(scratch,"cli-builds"),preload=[];
			if(repair)
			{await mkdir(observe);env.LEAN_BRIDGE_CACHE="off";delete env.LEAN_BRIDGE_CACHE_DIRECTORY;env.LEAN_BRIDGE_PYTHON_WORKER_CAPTURES=observe;preload.push("--import",new URL("./observe-python-worker-build.mjs",import.meta.url).href);}
			console.log("CPython "+floor+"/"+pass+": clean build and installed candidate callers");
			let tap;
			try
			{tap=execFileSync(process.execPath,[...preload,"--test","--test-reporter=tap","--test-concurrency=1","tests/helpers/python-host-task-project.mjs"],{cwd,env,maxBuffer: 12<<20,timeout: 55*60_000});}
			catch(e)
			{console.error(String(e.stdout??"").slice(-10000));throw e;}
			const names=await readdir(builds);assert.equal(names.length,1);assert.match(names[0],/^python-host-workers-[A-Za-z0-9]+$/u);
			const root=join(builds,names[0]),release=r=>join(root,"handoff-"+r),releases={},clients={};
			for(const removed of ["author","peer-author"])await assert.rejects(lstat(join(root,removed)),{code: "ENOENT"});
			for(const route of pythonWorkerRoutes)
			{
				const dir=release(route),r=await readPythonWorkerPackage(dir,floor,route,inputs);releases[route]=r;
				await copyFile(join(dir,"package-set-receipt.json"),join(folder,route+"-receipt.json"),constants.COPYFILE_EXCL);
				await copyFile(join(dir,"package-set-receipt.json.sha256"),join(folder,route+"-receipt.sha256"),constants.COPYFILE_EXCL);
				for(const artifact of [r.wheel,r.broker])
				{
					const key=artifact.sha256+".whl",file={name: basename(artifact.path),bytes: artifact.bytes};
					if(retained.has(key))
					{
						assert.deepEqual(retained.get(key),file);continue;
					}
					await copyFile(join(dir,artifact.path),join(wheels,key),constants.COPYFILE_EXCL);
					retained.set(key,file);
				}
			}
			pythonWorkerTap(tap,releases);
			if(repair)
			{
				assert.deepEqual((await readdir(observe)).sort(),pythonWorkerRoutes.map(r=>r+".json").sort());
				const builds=await Promise.all(pythonWorkerRoutes.map(async r=>JSON.parse(await readFile(join(observe,r+".json")))));
				captures.push({floor,pass,builds,releases});console.log("Worker CLI builds",floor,pass,sha256(canonicalJson(builds)));
			}
			for(const route of ["ordinary","reviewed"])clients[route]=await runPythonWorkerClient(py,floor,
				[route,"peer"].map(r=>join(release(r),"archives")),pythonWorkerInstalled(releases,route),programs);
			const trial={releases,clients};trials.push(trial);
			await write(join(folder,"trial.json"),trial);await writeFile(join(folder,"run.tap"),tap,{flag: "wx"});
			console.log("CPython "+floor+"/"+pass+" verified "+sha256(canonicalJson(trial)));
		}
		finally
		{await rm(scratch,{recursive: true,force: true});}
	}
	checkPythonWorkerTrials(floor,trials);floors[floor]=trials.map(v=>sha256(canonicalJson(v)));
}
if(repair)checkPythonWorkerBuilds(captures);
clean();const comparison={schemaVersion: 1,scope: repair?"repaired-installed-python-worker-wheels":"installed-python-worker-wheels",candidate: product,verifier,inputs,floors,interpreters,clientSha256,wheels: Object.fromEntries(retained),...repair?{captures: captures.map(({floor,pass,builds})=>({floor,pass,builds}))}:{}};
await write(join(out,"comparison.json"),comparison);console.log("Verified both independent CPython worker builds on each ABI: "+sha256(canonicalJson(comparison)));

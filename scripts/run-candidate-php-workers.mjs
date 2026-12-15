/** @file Build the frozen worker fixture twice; run the unmodified public PHP caller on both sides of a move. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {phpWorkerArchive} from "./lib/candidate-php-worker-archive.mjs";
import {phpWorkerCaller,phpWorkerObservation,phpWorkerSources,phpWorkerTest,phpWorkerTitle} from "./lib/candidate-php-worker-contract.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPhpWorkerBuilds,repairedPhpWorkerFixture} from "./lib/repaired-php-worker-builds.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,target,...extra]=args;assert.ok(checkout&&target&&!extra.length);const candidate=repair?workshopPackageProduct:corpusCandidate;
const cwd=await realpath(checkout),out=resolve(target),git=(...args)=>execFileSync("git",args,{cwd});
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const pins=phpWorkerSources(f=>git("show",candidate+":"+f));
for(const [path,pin] of Object.entries(pins))assert.equal(sha256(await readFile(join(cwd,path))),pin,path);
const load=p=>import(pathToFileURL(join(cwd,p))),save=(p,x)=>writeFile(p,canonicalJson(x),{flag: "wx"}),json=async p=>JSON.parse(await readFile(p));
const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs");
const {installPhpIOComponents}=await load("tests/helpers/php-io-install.mjs");
const {schedulerRepositories}=await load("tests/helpers/php-task-feed.mjs");
const fixture=repair?repairedPhpWorkerFixture(await readFile(join(cwd,phpWorkerTest)),cwd):null;
if(repair)
{
	execFileSync(process.execPath,[fileURLToPath(new URL("./check-repaired-php-worker-inputs.mjs",import.meta.url)),cwd],{stdio: "inherit"});
	execFileSync(process.execPath,["--input-type=module","--check"],{input: fixture});
}
if(target==="--preflight")
{console.log("Verified frozen native PHP worker source, public caller and original install helpers.");}
else
{
	const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
	const php=await realpath(process.env.LEAN_BRIDGE_PHP_HOST_INTERPRETERS);assert.match(php,/\/php8\.3$/u);
	const phpVersion=execFileSync(php,["-n","-r","echo PHP_VERSION;"],{encoding: "utf8"});assert.match(phpVersion,/^8\.3\.\d+$/u);
	const tools={php: phpVersion,binary: sha256(await readFile(php)),composer: execFileSync(process.env.LEAN_BRIDGE_COMPOSER,["--no-ansi","--version"],{encoding: "utf8"}).trim().split("\n")[0]};
	const scheduler=await schedulerRepositories(process.env.LEAN_BRIDGE_PHP_SCHEDULER_CACHE);
	const control=join(out,"control");await mkdir(out);await mkdir(control);
	const trials=[],captures=[];
	for(const pass of ["first","second"])
	{
		console.log("Starting "+pass+" native PHP worker build and exact-archive installation");
		const scratch=await mkdtemp(join(tmpdir(),"lb-php-worker-")),trial=join(out,pass);await mkdir(trial);
		const probe=repair?await mkdtemp(join(tmpdir(),"lb-php-worker-probe-")):null;
		try
		{
			const file=repair?join(probe,"original.test.mjs"):phpWorkerTest;if(repair)await writeFile(file,fixture,{flag: "wx"});
			let tap;try
			{tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",file],{cwd,env: {...process.env,LEAN_BRIDGE_PHP_HOST_TASK_OUTPUT: scratch,LEAN_BRIDGE_PHP_HOST_TASK_REPLAY: "",...repair?{LEAN_BRIDGE_CACHE: "off",LEAN_BRIDGE_PHP_WORKER_CAPTURES: probe,LEAN_BRIDGE_PHP_WORKER_REVIEW: fileURLToPath(new URL("../docs/evidence/package-repair-f3376a0/php-worker-review.json",import.meta.url))}:{}},encoding: "utf8",maxBuffer: 4<<20,timeout: 22*60_000});}
			catch(e)
			{process.stderr.write(e.stdout||"");throw e;}
			checkCorpusTap(tap,phpWorkerTitle);await writeFile(join(control,pass+".tap"),tap,{flag: "wx"});
			const roots=await readdir(scratch);assert.equal(roots.length,1);assert.match(roots[0],/^php-amp-host-/u);
			const packs={},runs={};
			for(const route of ["ordinary","reviewed"])
			{
				const original=join(scratch,roots[0],route),release=join(original,"handoff"),pack=join(trial,route);
				await copyPackageSetHandoff(release,pack);
				for(const name of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,name),join(pack,name));
				const p=await phpWorkerArchive(pack,route),c=await json(join(original,"consumer.json"));packs[route]=p;
				assert.deepEqual([c.route,c.api,c.receipt,c.artifact],[route,p.review,p.receipt,p.archive]);assert.equal(c.results.length,1);const initial=phpWorkerObservation(c.results[0]);assert.equal(initial.php,tools.php);
				await copyFile(join(original,"consumer.json"),join(control,pass+"-"+route+"-original.json"));
				const stage=join(scratch,"fresh-"+route),source=join(stage,"caller"),installed=join(stage,"first deployment"),moved=join(stage,"moved again");
				await mkdir(source,{recursive: true});await copyFile(join(cwd,phpWorkerCaller),join(source,"client.php"));
				const {components}=await installPhpIOComponents(stage,source,installed,[pack],scheduler);
				assert.equal(components[0].receiptSha256,p.receipt);
				const lock=await json(join(installed,"composer.lock")),deps=lock.packages.map(x=>{
					assert.equal(x.dist.type,"zip");assert.ok(x.dist.url.startsWith("file://"));assert.match(x.dist.shasum,/^[a-f0-9]{40}$/u);
					return [x.name,x.version,x.dist.shasum];
				});
				const run=async dir=>{
					assert.equal(sha256(await readFile(join(dir,"client.php"))),pins[phpWorkerCaller]);
					const env={LANG: "C.UTF-8",PATH: "/no-tools",LEAN_NUM_THREADS: "1",TMPDIR: stage},flags=["-n"];
					if(execFileSync(php,["-n","-r","echo (int)extension_loaded('ffi');"],{cwd: dir,env,encoding: "utf8"})!=="1")flags.push("-d","extension=ffi");
					return phpWorkerObservation(JSON.parse(runCleanStockApplication(php,[...flags,"-d","ffi.enable=1","client.php"],{cwd: dir,env,encoding: "utf8",timeout: 120000,maxBuffer: 1<<20})));
				};
				const before=await run(installed);await rename(installed,moved);const after=await run(moved);
				assert.deepEqual(before,initial);assert.deepEqual(after,before);runs[route]={original: initial,installed: before,relocated: after,deps};
				console.log(pass+"/"+route+" installed and relocated PHP worker caller "+sha256(canonicalJson(runs[route])));
			}
			assert.notEqual(packs.ordinary.tree,packs.reviewed.tree);assert.notEqual(packs.ordinary.receipt,packs.reviewed.receipt);assert.equal(packs.ordinary.review,packs.reviewed.review);
			trials.push({pass,packs,runs,tap: sha256(tap)});guard();
			if(repair)
			{
				assert.deepEqual((await readdir(probe)).sort(),["ordinary.json","original.test.mjs","reviewed.json"]);
				const builds=await Promise.all(["ordinary","reviewed"].map(k=>json(join(probe,k+".json"))));
				captures.push({pass,builds});console.log("Native PHP worker "+pass+" build calls "+sha256(canonicalJson(builds)));
			}
		}finally
		{await rm(scratch,{recursive: true,force: true});if(probe)await rm(probe,{recursive: true});}
	}
	assert.deepEqual(trials[0].packs,trials[1].packs);assert.deepEqual(trials[0].runs,trials[1].runs);
	if(repair)checkPhpWorkerBuilds(captures,trials);
	const comparison={schemaVersion: 1,candidate,verifier,pins,tools,trials,...repair?{captures}:{}};await save(join(control,"comparison.json"),comparison);
	console.log("Verified native PHP worker releases "+sha256(canonicalJson(comparison)));
}

/** @file Build ordinary, reviewed and peer Maven handoffs twice using the immutable candidate's offline CLI and installed Java/Kotlin test. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkJvmWorkerInputs,checkJvmWorkerBuilds} from "./lib/repaired-jvm-worker-builds.mjs";
import {checkJvmWorkerCalls,checkJvmWorkerPeer,jvmWorkerRoutes,jvmWorkerSourceWitness,readJvmWorkerHandoff,workerInputPaths,workerTest,workerTitle} from "./lib/candidate-jvm-worker-evidence.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const candidate=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":corpusCandidate;
const [checkout,dest,...other]=args;assert.ok(checkout&&dest&&!other.length);
const cwd=await realpath(checkout),out=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs={},hash=v=>sha256(canonicalJson(v)),sources=jvmWorkerSourceWitness(get);
for(const p of workerInputPaths)
{const b=get(p);inputs[p]=sha256(b);if(dest!=="--preflight")assert.deepEqual(await readFile(join(cwd,p)),b);}
if(repair)checkJvmWorkerInputs(inputs);
assert.match(get("tests/fixtures/jvm-tasks/prerequisites.xml").toString(),/<artifactId>kotlinx-coroutines-core-jvm<\/artifactId><version>1\.8\.0<\/version>/u);
assert.equal(JSON.parse(get("config/cli-package.v1.json")).files.filter(p=>p.startsWith("docs/evidence/")).length,0);
if(dest==="--preflight")
{console.log("Candidate JVM worker inputs: "+hash(inputs)+"; original installed callers: "+JSON.stringify(sources));process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));
const load=p=>import(pathToFileURL(join(cwd,p))),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const seed=await realpath(process.env.LEAN_BRIDGE_JVM_IO_M2_SEED),locked={};
for(const p of ["org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar","org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/1.8.0/kotlinx-coroutines-core-jvm-1.8.0.jar"])locked[p]=sha256(await readFile(join(seed,p)));
await assert.rejects(readdir(join(seed,"org/leanbridge")),{code: "ENOENT"});
const comparison={schemaVersion: 1,candidate,verifier,inputs,sources,locked,trials: []},meta=join(out,"observations");
await mkdir(out);await mkdir(meta);
for(const pass of ["first","second"])
{
	const work=await mkdtemp(join(tmpdir(),"lb-maven-worker-build-")),keep=join(work,"handoffs"),temp=join(work,"scratch"),reports=join(meta,pass);
	try
	{
		await mkdir(keep);await mkdir(temp);await mkdir(reports);
		const env={...process.env,TMPDIR: temp,LEAN_BRIDGE_JVM_WORKER_HANDOFFS: keep,LEAN_BRIDGE_JVM_WORKER_OBJECT_OUTPUT: reports};
		delete env.LEAN_BRIDGE_JVM_WORKER_REPLAY;delete env.NODE_TEST_CONTEXT;
		const observe=join(work,"observed-builds"),preload=[];
		if(repair)
		{await mkdir(observe);env.LEAN_BRIDGE_JVM_BUILD_OBSERVATIONS=observe;env.LEAN_BRIDGE_CACHE="off";delete env.LEAN_BRIDGE_CACHE_DIRECTORY;preload.push("--import",new URL("./observe-jvm-worker-build.mjs",import.meta.url).href);}
		console.log(pass+": building all three fresh releases and running both original Maven clients");
		let tap;try
		{tap=execFileSync(process.execPath,[...preload,"--test","--test-concurrency=1","--test-reporter=tap",workerTest],{cwd,env,maxBuffer: 12<<20,timeout: 62*60_000});}
		catch(e)
		{console.error(String(e.stdout??"").slice(-8000));throw e;}
		checkCorpusTap(tap.toString(),workerTitle);await writeFile(join(reports,"run.tap"),tap,{flag: "wx"});
		const roots=await readdir(keep);assert.equal(roots.length,1);assert.match(roots[0],/^jvm-worker-releases-[a-zA-Z0-9]+$/u);
		const released=join(keep,roots[0]),packs={},observations={};
		for(const route of jvmWorkerRoutes)
		{
			const dir=join(released,route),retained=join(out,route);packs[route]=await readJvmWorkerHandoff(dir,route);
			await copyFile(join(dir,"package-set-receipt.json"),join(reports,route+"-receipt.json"));
			if(pass==="first")
			{
				const saved=await retainPackageSetEvidence(dir,retained);assert.equal(saved.receiptSha256,packs[route].receipt);
				for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(dir,f),join(retained,f));
			}
		}
		checkJvmWorkerPeer(packs);
		for(const route of ["ordinary","reviewed"])
		{
			const b=await readFile(join(reports,route+".json")),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));
			checkJvmWorkerCalls(r,route,packs,sources);observations[route]=r;
			const line="# "+JSON.stringify({packages: r.packages,consumers: r.consumers});
			// TAP preserves insertion order from the original test; JSON.parse ignores object key order.
			const diagnostics=tap.toString().split(/\r?\n/u).filter(l=>l.startsWith("# {")).map(l=>JSON.parse(l.slice(2)));
			assert.equal(diagnostics.filter(x=>hash(x)===hash(JSON.parse(line.slice(2)))).length,1);
		}
		const facts={packs,observations};if(pass==="second")assert.deepEqual(facts,comparison.trials[0].facts);
		const trial={pass,facts,tap: sha256(tap)};
		if(repair)
		{
			assert.deepEqual((await readdir(observe)).sort(),jvmWorkerRoutes.map(r=>r+".json"));
			trial.builds={};for(const r of jvmWorkerRoutes)trial.builds[r]=JSON.parse(await readFile(join(observe,r+".json")));
		}
		comparison.trials.push(trial);console.log(pass+" Maven worker trial "+hash(trial));clean();
	}finally
	{await rm(work,{recursive: true});}
}
if(repair)checkJvmWorkerBuilds(comparison.trials);
await writeFile(join(meta,"comparison.json"),canonicalJson(comparison),{flag: "wx"});console.log("Maven worker comparison "+hash(comparison));clean();

/** @file Reinstall the two structural Subtype components by name in Node, strict TypeScript and real browsers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createRequire} from "node:module";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedBrowserCorpus} from "../tests/helpers/type-corpus-browser.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {runDependentConsumers} from "./lib/candidate-dependent-install.mjs";
import {npmContractArchive,npmContractProfiles} from "./lib/candidate-npm-contracts.mjs";
import {checkStructuralNpmRoots,structuralNpmArgument,structuralNpmInputs,structuralNpmOrigin} from "./lib/repaired-structural-npm.mjs";
import {structuralNpmPositions} from "./lib/repaired-structural-npm-inventory.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,out,saved,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href),hash=v=>sha256(canonicalJson(v));
const object=p=>git("show","HEAD:"+p);const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();for(const [p,id] of Object.entries(structuralNpmInputs))assert.equal(git("rev-parse","HEAD:"+p).toString().trim(),id);
const dir="tests/fixtures/type-corpus/consumers/browser/";
for(const name of ["tests/helpers/type-corpus-browser-build.mjs",...["plain.mjs","react.mjs","worker-main.mjs","worker.mjs"].map(n=>dir+n)])assert.deepEqual(await readFile(join(cwd,name)),object(name));
const lock=JSON.parse(object("package-lock.json")),require=createRequire(import.meta.url);
for(const pkg of ["playwright","playwright-core","typescript","vite"])assert.equal(require(pkg+"/package.json").version,lock.packages["node_modules/"+pkg].version);
const caller=object("tests/fixtures/structural-subtype-consumers/javascript.mjs").toString(),typed=await readFile(new URL("../tests/fixtures/candidate-npm-consumers/structuralsubtypes.ts",import.meta.url));
assert.equal(sha256(caller),"b3cb460391e0b65f23a6b59b73beacd9643e33821345ffd730d82d7050c9c632");assert.equal(sha256(typed),"36a97b25793bbbc8e7c8880a7bc092aee7adec4fcc51992a30ccc9ca3eceb2f8");
// A matching Playwright npm version does not mean its locked browsers are installed and launchable.
// Check all three before downloading an archive or starting a partial replay.
const playwright=require("playwright"),checkedEngines={};
for(const engine of ["chromium","firefox","webkit"])
{
	let browser;
	try
	{
		browser=await playwright[engine].launch({headless: true,...engine==="chromium"?{args: ["--no-sandbox"]}:{}});
		const page=await browser.newPage();assert.equal(await page.evaluate(()=>6*7),42);checkedEngines[engine]=browser.version();
	}
	catch(error)
	{throw new Error("Cannot launch the locked "+engine+" engine; check PLAYWRIGHT_BROWSERS_PATH and system dependencies.",{cause: error});}
	finally
	{await browser?.close();}
}
if(out==="--preflight")
{console.log("Verified the original JS, strict TS and browser applications, and launched",checkedEngines);process.exit(0);}
const lane={
	...structuralNpmOrigin
	, artifactProduct: workshopPackageProduct
	, only: "structural-npm"
	, artifactPrefix: ""
	, tag: "repaired-npm-structural"
	, workflow: "successor-npm-fields.yml"
	, title: "Verify direct structural Subtype arguments across npm hosts"
	, maxMiB: 96
	, requireSuccess: true
	, setup: ["Check out the verifier without retained evidence","Check out the exact product","Install pinned tools and verify the structural Subtype author inputs","Build the locked engine and shared Wasm runtime once"]
	, execution: "Build both structural npm author routes twice and execute the installed applications"
	, uploadStep: "Retain the four structural npm builds and their original installed consumers"
};
const {a,events,log}=singleSuccessorUpload(lane);
const result=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const bytes=await readFile(join(root,"comparison.json")),c=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(c));
	assert.deepEqual([c.product,c.verifier,c.input,c.rootHash],[workshopPackageProduct,lane.verifier,hash(structuralNpmInputs),checkStructuralNpmRoots(c.routes)]);
	const {structuralSubtypeReview}=await load("tests/helpers/structural-subtype-installed-fixture.mjs");assert.deepEqual(c.site,structuralNpmArgument(structuralSubtypeReview()));
	const expected=[],rows=[];
	for(const route of ["ordinary","reviewed"])
{
		const d=join(root,route),data=join(d,"records",route),tap=join(d,"run.tap"),path=route==="ordinary"?"ordinary-source":"reviewed-ir";
		const logs=execFileSync(process.execPath,["scripts/check-structural-subtype-ci.mjs","--lane","node-browser","--route",route,"--producer",c.product,"--directory",data,"--tap",tap],{cwd,maxBuffer: 4<<20});
		assert.deepEqual(logs,await readFile(join(d,"verification.json")));const verified=JSON.parse(logs);
		assert.deepEqual([verified.checks,verified.rejections,verified.nodeExecutions,verified.browserExecutions,verified.lifecycleObservations],[3028,1020,2,12,51]);
		const report=JSON.parse(await readFile(join(data,"report.json"))),original=JSON.parse(await readFile(join(data,"browser.json")));
		const releases=[];for(const [i,capture] of c.routes[route].entries())
{
			const hand=join(d,"archives","author-"+i),facts=await npmContractArchive(hand,"structural-subtype",caller,path);
			assert.deepEqual(JSON.parse(await readFile(join(hand,"capture.json"))),capture);
			assert.deepEqual([facts.receipt,facts.binding,facts.ir,facts.component,facts.runtime],[capture.receipt,capture.binding,capture.ir,capture.component,capture.runtime]);
			assert.deepEqual([facts.component,facts.runtime],[report.builds[i].componentArchiveSha256,report.builds[i].runtimeArchiveSha256]);releases.push(facts);
}
		const [facts]=releases;assert.deepEqual(releases[1],facts);const scratch=await mkdtemp(join(tmpdir(),"lb-structural-by-name-"));
		try
{
			const clients=await runDependentConsumers({handoff: join(d,"archives/author-0"),scratch,load,route: path,facts,lock,contractSuite: "structural-subtype",contractCaller: caller,browserRun: o=>installedBrowserCorpus({...o,fixtureRepository: cwd})});
			assert.deepEqual(Object.keys(clients.profiles).sort(),[...npmContractProfiles].sort());
			const node=clients.profiles["node-javascript"],ts=clients.profiles["node-typescript"];assert.deepEqual(node.observation,{checks: 3028,rejections: 1020});
			assert.deepEqual([ts.sourceSha256,ts.result,ts.relocated,ts.resolved],[sha256(typed),{valid: String(1n<<100n),rejected: true,recovered: "1"},true,node.resolved]);
			for(const prior of original.reports)for(const v of clients.profiles[prior.profile].browser.executions)
{
				const matches=prior.browser.executions.filter(b=>b.engine===v.engine&&b.variant===v.variant);assert.equal(matches.length,1);
				assert.deepEqual(matches[0].observation.results,{module: "structuralsubtypes",...v.observation.results});
}
			rows.push({route,facts,clients,original: verified,tap: sha256(await readFile(tap)),report: hash(report),browser: hash(original)});
}finally
{await rm(scratch,{recursive: true});}
		expected.push("Structural npm "+route+" started "+c.input,"Structural npm "+route+" verified "+hash(c.routes[route]));clean();
}
	expected.push("Structural npm paired "+sha256(bytes));assert.deepEqual(events.filter(e=>e.startsWith("Structural npm ")),expected);
	assert.notEqual(rows[0].facts.sourceTree,rows[1].facts.sourceTree);assert.equal(rows[0].facts.runtime,rows[1].facts.runtime);
	return {scope: "repaired-stock-structural-npm",hosted: {run: lane.run,job: lane.job,verifier: lane.verifier,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},comparison: sha256(bytes),...c,rows};
});
const corpus=await readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-original-corpus.json",import.meta.url));
assert.equal(structuralNpmPositions(result,corpus,new Set()).length,10);
await writeFile(out,canonicalJson(result),{flag: "wx"});console.log("Verified direct Subtype arguments in both author packages across five npm hosts: "+hash(result));

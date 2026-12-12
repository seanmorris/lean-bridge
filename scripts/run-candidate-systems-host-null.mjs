/** @file Run the candidate's unchanged systems HostNull release gate twice; retain the packages only once. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {copyFile,cp,lstat,mkdir,mkdtemp,open,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedNullPositions} from "./lib/candidate-npm-contracts.mjs";
import {checkCorpusTap,corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkSystemsNullInputs} from "./lib/repaired-systems-null.mjs";

const [checkout,destination,mode,...rest]=process.argv.slice(2);assert.ok(checkout && destination && !rest.length && (!mode || mode==="--successor" || mode==="--repair"));
const candidate=mode==="--repair"?workshopPackageProduct:mode?"c601940973e36c37c08b118f29538180f435b2ae":corpusCandidate;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
const {hostNullReviewedIr}=await load("tests/helpers/host-null-fixture.mjs"),{readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {hostNullSystemsChecks: checks,hostNullSystemsProfiles: profiles}=await load("tests/helpers/host-null-systems-installed.mjs");
const positions=["parameter","result","field","callback-parameter","callback-result"],routes=["ordinary","reviewed"];
assert.deepEqual(installedNullPositions(hostNullReviewedIr()),positions);assert.deepEqual(profiles,["c","cpp","rust","wit-wasi"]);assert.deepEqual(checks,{c: 38,cpp: 19,rust: 17,"wit-wasi": 51});
const fixture="tests/fixtures/onboarding/host-null/",file="tests/systems-host-null.test.mjs",runner="scripts/run-host-null-systems-ci.sh";
const callers=profiles.map(p=>"tests/fixtures/host-null-consumers/"+p+"."+({c: "c",cpp: "cpp",rust: "rs","wit-wasi": "c"}[p]));
const title="installed systems HostNull preserves all five positions on both author routes",inputs={};
for(const p of [file,runner,"scripts/check-host-null-systems-ci.mjs","tests/helpers/host-null-fixture.mjs","tests/helpers/host-null-systems-installed.mjs","tests/helpers/type-corpus-rust.mjs","tests/helpers/copied-fixture-install.mjs","tests/helpers/fin-container-edge-closure.mjs",...callers,...(await nativeArtifactPaths(join(cwd,fixture))).map(n=>fixture+n)])
{
	const b=git("show",candidate+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));inputs[p]=sha256(b);
}
assert.ok(git("show",candidate+":"+file).includes(Buffer.from('test("'+title+'"')));
if(mode==="--repair")checkSystemsNullInputs(inputs);
if(destination==="--preflight")
{console.log("Authenticated the systems author, four original clients, exact test and package checker");process.exit(0);}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const output=resolve(destination);await mkdir(output);const byRoute={ordinary: [],reviewed: []},roots=new Set();
const build=join(cwd,"build"),original=join(build,"host-null-systems-ci"),json=async p=>{
	const b=await readFile(p),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;
};
const digestFile=async p=>{const hash=createHash("sha256");for await(const chunk of createReadStream(p)) hash.update(chunk);return hash.digest("hex");};
for(const pass of ["first","second"])
{
	await assert.rejects(lstat(original),{code: "ENOENT"});await assert.rejects(lstat(original+".tap"),{code: "ENOENT"});
	console.log(pass+": execute unchanged systems HostNull release and relocation checks");
	const marker=join(output,"cache-observer-"+pass);
	if(!mode)execFileSync("bash",[runner],{cwd,stdio: "inherit",timeout: 3700000});
	else
	{
		await mkdir(marker);await mkdir(build,{recursive: true});const log=await open(original+".tap","wx");
		try
		{
			const args=["--import",new URL("./lib/successor-host-null-preload.mjs",import.meta.url).href,"--test","--test-concurrency=1","--test-reporter=tap",file];
			const env={...process.env,LEAN_BRIDGE_NULLABLE_OBSERVER: marker,LEAN_BRIDGE_SYSTEMS_HOST_NULL_TEST: "1",LEAN_BRIDGE_SYSTEMS_HOST_NULL_OUTPUT: original,LEAN_BRIDGE_SYSTEMS_HOST_NULL_ROUTES: "ordinary,reviewed"};
			execFileSync(process.execPath,args,{cwd,timeout: 3700000,stdio: ["ignore",log.fd,log.fd],env});
		}
		catch(error)
		{console.error((await readFile(original+".tap","utf8")).slice(-8000));throw error;}
		finally
		{await log.close();}
		await rename(original+".tap",join(original,"run.tap"));
		const checked=execFileSync(process.execPath,["scripts/check-host-null-systems-ci.mjs","--producer",candidate,"--directory",original,"--tap",join(original,"run.tap")],{cwd});
		await writeFile(join(original,"verified.json"),checked,{flag: "wx"});
	}
	const scratch=await mkdtemp(join(build,"systems-null-pass-")),product=join(scratch,"product");
	try
	{
		await rename(original,product);
		const tap=await readFile(join(product,"run.tap")),v=await json(join(product,"verified.json")),summary=await json(join(product,"summary.json"));
		checkCorpusTap(tap.toString(),title);
		assert.deepEqual(v,{producerCommit: candidate,routes,profiles,cells: 40,checks: 500,executions: 16});
		assert.deepEqual(summary.cells,routes.flatMap(route=>profiles.flatMap(profile=>positions.map(position=>({route,profile,position})))));
		for(const [i,route] of routes.entries())
		{
			const dir=join(product,route),retained=join(output,route,pass);await mkdir(retained,{recursive: true});
			const report=await json(join(dir,"report.json"));assert.deepEqual(report,summary.routes[i]);assert.equal(report.route,route);
			const handoff=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			assert.deepEqual([report.packages,report.receiptSha256,report.sourceTreeSha256],[receipt.packages,result.receiptSha256,receipt.source.treeSha256]);
			const artifacts={};
			for(const prefix of ["handoff","dependency-handoff"])
			{
				for(const n of await nativeArtifactPaths(join(dir,prefix))) artifacts[prefix+"/"+n]=await digestFile(join(dir,prefix,n));
				if(pass==="first") await cp(join(dir,prefix),join(retained,prefix),{recursive: true,errorOnExist: true,force: false});
			}
			assert.equal(artifacts["dependency-handoff/"+report.rustDependencies.archive],report.rustDependencies.sha256);
			const facts={tree: report.sourceTreeSha256,binding: report.bindingIrSha256,semantic: report.bindingIrSemanticSha256,model: report.modelSha256,receipt: result.receiptSha256,artifacts};
			if(pass==="second") assert.deepEqual(facts,byRoute[route][0].facts,route+" reproducibility");
			for(const n of await nativeArtifactPaths(dir)) if(!Object.hasOwn(artifacts,n))
			{
				const target=join(retained,n);await mkdir(dirname(target),{recursive: true});await copyFile(join(dir,n),target);
			}
			for(const n of ["run.tap","summary.json","verified.json"]) await copyFile(join(product,n),join(retained,n));
			let cache;
			if(mode)
			{
				const o=await json(join(marker,route+".json"));assert.deepEqual([o.receipt,o.source,o.binding],[facts.receipt,facts.tree,facts.binding]);
				for(const path of [o.project,o.build])
				{assert.ok(!roots.has(path));roots.add(path);await assert.rejects(lstat(path),{code: "ENOENT"});}
				cache={policy: "off",root: sha256(o.project),output: sha256(o.build),receipt: o.receipt};
				if(pass==="second")for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256"])
				{await mkdir(join(retained,"handoff"),{recursive: true});await copyFile(join(handoff,file),join(retained,"handoff",file));}
			}
			byRoute[route].push({pass,facts,report: sha256(canonicalJson(report)),summary: sha256(canonicalJson(summary)),tap: sha256(tap),originalCheck: sha256(canonicalJson(v)),...(cache?{cache}:{})});
		}
	}
	finally
	{await rm(scratch,{recursive: true});}
	clean();
	if(mode)await rm(marker,{recursive: true});
}
const a=byRoute.ordinary[0].facts,b=byRoute.reviewed[0].facts;assert.equal(a.semantic,b.semantic);for(const k of ["tree","binding","model","receipt"]) assert.notEqual(a[k],b[k]);
for(const [route,builds] of Object.entries(byRoute))
{
	const bytes=canonicalJson({schemaVersion: 1,candidate,verifier,group: "systems",route,profiles,inputs,builds});
	await writeFile(join(output,route,"comparison.json"),bytes,{flag: "wx"});console.log(route+" verified systems HostNull "+sha256(bytes));
}

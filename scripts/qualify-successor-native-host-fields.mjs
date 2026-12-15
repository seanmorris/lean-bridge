/** @file Build and install both Gauge host profiles from each independently pinned author route. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {gaugeCmake,gaugeNative,gaugePublicApi} from "./lib/successor-gauge-contract.mjs";
import {inspectGauge,checkGaugeTrial,gaugePositions} from "./lib/successor-native-host-fields.mjs";
import {nestedProduct} from "./lib/successor-native-nested.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {originalGaugeSdk,checkGaugeRebuild,gaugeConfigHashes} from "./lib/repaired-gauge-builds.mjs";
import {captureNativeHostReceipt} from "./lib/native-host-build-receipt.mjs";

const [checkout,destination,...extra]=process.argv.slice(2),repair=extra[0]==="--repair";assert.ok(destination);assert.deepEqual(extra,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:nestedProduct,history=repair?await originalGaugeSdk():null,builds=[],roots=new Set();
const p=await realpath(checkout),out=resolve(destination),preflight=destination==="--preflight";process.chdir(p);
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=dir=>git(dir,"rev-parse","HEAD").toString().trim();
const clean=()=>{assert.equal(head(p),product);assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);};clean();
const verifier=head(fileURLToPath(new URL("..",import.meta.url))),load=f=>import(pathToFileURL(join(p,f)));
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {prepareNativeHostFixture}=await load("tests/helpers/native-host-import-check.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const save=(f,obj)=>writeFile(f,canonicalJson(obj),{flag: "wx"}),hash=x=>sha256(canonicalJson(x)),passes={};
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	passes[pass]=[];
	for(const h of ["c","cpp"])for(const route of ["ordinary","reviewed"])
	{
		const expected=gaugeNative[h],caller=git(p,"show",product+":tests/fixtures/"+h+"-host-record/consumer."+h);
		assert.equal(sha256(caller),expected.caller);
		const folder=join(out,pass,h,route),work=await mkdtemp(join(tmpdir(),"gauge-author-")),project=join(work,"author"),release=join(work,"release"),root=sha256(work);
		let captured;
		try
		{
			await prepareNativeHostFixture(project,h);await copyFile(join(p,"LICENSE"),join(project,"LICENSE"));
			const source=git(p,"show",product+":tests/fixtures/dotnet-host-record/Workshop.lean").toString().replaceAll("LeanBridge.Host.Dotnet","LeanBridge.Host."+(h==="c"?"C":"Cpp"));
			await writeFile(join(project,"Workshop.lean"),source);
			const cfgFile=join(project,"lean-bridge.exports.json"),cfg=JSON.parse(await readFile(cfgFile));
			const review=gaugePublicApi(h,JSON.parse(await readFile(join(project,"lean-bridge.hosts.json"))),route);
			if(route==="reviewed")
			{delete cfg.exports;await save(join(project,"records.binding-ir.json"),review);}
			else cfg.exports=["Gauge.createPair","Gauge.flip","Gauge.sumRead","Gauge.choose","Gauge.duplicateSample"];
			await writeFile(cfgFile,canonicalJson(cfg));assert.equal((await inspectLeanProject(project)).sourceTreeSha256,expected[route]);
			if(repair)
			{assert.equal(hash(cfg),gaugeConfigHashes[h][route]);if(route==="reviewed")assert.equal(hash(review),expected.review);}
			if(preflight)continue;
			console.log("Gauge SDK",pass,h,route,"started",root);
			const options={projectRoot: project,outputRoot: release,targets: [h],environment: nativeFixtureEnvironment([h]),cache: {policy: "off",directory: null}};
			const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			if(repair)
			{
				assert.deepEqual([built.project,built.output,built.targets],[await realpath(project),await realpath(release),[h]]);assert.equal(built.packages.length,1);
				captured={
					product
					, pass
					, host: h
					, route
					, root
					, author: sha256(built.project)
					, output: sha256(built.output)
					, targets: built.targets
					, cache: options.cache
					, config: hash(cfg)
					, review: route==="reviewed"?hash(review):null
					, tree: expected[route]
					, binding: built.bindingIrSha256,...await captureNativeHostReceipt(built,h)};
			}
			await mkdir(folder,{recursive: true});await retainPackageSetEvidence(release,join(folder,"handoff"));
			for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,f),join(folder,f));
		}
		finally
		{await rm(work,{recursive: true});}
		await assert.rejects(access(work),{code: "ENOENT"});
		const {row,archivePath,selected}=await inspectGauge(folder,h,route);
		const trial=await callbackSdkMove(row,await readFile(archivePath),caller,{project: gaugeCmake(h),traceInitializers: true,expectedNeeded: [row.library],normalize: stdout=>{assert.equal(stdout,expected.output);return stdout;}});
		checkGaugeTrial(trial,row,selected);const entry={root,row,selected,trial};await save(join(folder,"trial.json"),{root,trial});passes[pass].push(entry);
		if(repair)
		{checkGaugeRebuild(history,pass,entry,captured,roots);builds.push(captured);}
		if(pass==="second")
		{assert.deepEqual(row,passes.first[passes.second.length-1].row);await rm(archivePath);}
		console.log("Gauge SDK",pass,h,route,"verified",hash(entry));clean();
	}
}
if(preflight)console.log("Both native Gauge hosts match their ordinary and reviewed inputs and original callers.");
else
{gaugePositions(passes);if(repair)assert.equal(roots.size,24);const result={product,verifier,passes,...repair?{builds}:{}};await save(join(out,"comparison.json"),result);console.log("Gauge SDK paired",hash(result));}

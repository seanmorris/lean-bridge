/** @file Build and deploy stock effect SDKs twice per host and author; check the original downstream clients after a move. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {nestedProduct} from "./lib/successor-native-nested.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeEffectBuilds,nativeEffectConfig,nativeEffectControl} from "./lib/repaired-native-effect-builds.mjs";
import {deliveryPositions,inspectDeliverySdk} from "./lib/successor-effect-sdk.mjs";
import {journalSpec} from "./lib/successor-journal-sdk.mjs";
import {pulseSpec} from "./lib/successor-pulse-sdk.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";

const [checkout,dest,suite="pulse",...extra]=process.argv.slice(2),repair=extra[0]==="--repair";assert.ok(dest);assert.deepEqual(extra,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:nestedProduct,control=repair?await nativeEffectControl(suite):null,captures=[];
const suites={journal: journalSpec,pulse: pulseSpec};assert.ok(Object.hasOwn(suites,suite));const spec=suites[suite];
const p=await realpath(checkout),out=resolve(dest),preflight=dest==="--preflight",git=(dir,...args)=>execFileSync("git",["-C",dir,...args]);
const head=dir=>git(dir,"rev-parse","HEAD").toString().trim(),verifier=head(fileURLToPath(new URL("..",import.meta.url)));
const read=f=>git(p,"show",product+":"+f),load=f=>import(pathToFileURL(join(p,f))),hash=v=>sha256(canonicalJson(v));
process.chdir(p);const clean=()=>{assert.equal(head(p),product);assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);};clean();
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),rows=[],trials={},roots={};if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	const releases=[];trials[pass]=[];roots[pass]=[];
	for(const route of ["ordinary","reviewed"])for(const host of ["c","cpp"])
	{
		const work=await mkdtemp(join(tmpdir(),suite+"-stock-")),author=join(work,"author"),release=join(work,"release"),folder=join(out,pass,route,host);
		const {caller,project}=spec.client(host,read);roots[pass].push(sha256(work));let capture;
		try
		{
			await mkdir(author);const fixture="tests/fixtures/"+spec.fixture+"/";
			for(const file of [spec.module+".lean","lean-toolchain","lakefile.toml","lean-bridge.exports.json"])
			{
				let b=read(fixture+file);
				if(file==="lean-bridge.exports.json"&&suite==="pulse"&&host==="cpp")
				{const c=JSON.parse(b);c.targets.cpp={name: "pulse",version: "1.0.0"};b=canonicalJson(c);}
				await writeFile(join(author,file),b,{flag: "wx"});
			}
			if(route==="reviewed")await writeFile(join(author,suite+".binding-ir.json"),canonicalJson(spec.review()),{flag: "wx"});
			const tree=(await inspectLeanProject(author)).sourceTreeSha256;assert.equal(tree,spec.trees[host][route]);
			if(repair)
			{
				const row=control.rows.find(r=>r.profile===host&&r.path===(route==="ordinary"?"ordinary-source":"reviewed-ir"));
				assert.deepEqual([tree,sha256(caller),sha256(project.source)],[row.tree,row.caller,row.cmake]);
				assert.equal(hash(JSON.parse(await readFile(join(author,"lean-bridge.exports.json")))),nativeEffectConfig[suite][host]);
			}
			if(preflight)continue;
			console.log(spec.module,pass,route,host,"started",roots[pass].at(-1));
			const options={projectRoot: author,outputRoot: release,targets: [host],environment: nativeFixtureEnvironment([host]),cache: {policy: "off",directory: null}};
			const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			if(repair)
			{
				const cfg=hash(JSON.parse(await readFile(join(author,"lean-bridge.exports.json"))));
				assert.deepEqual([built.project,built.output,built.targets,built.configurationSha256,built.packages.length],
					[await realpath(author),await realpath(release),options.targets,cfg,1]);
				const [pkg]=built.packages;assert.equal(pkg.artifacts.length,1);
				capture={
					pass
					, host
					, route
					, author: sha256(built.project)
					, output: sha256(built.output)
					, tree
					, config: cfg
					, review: built.reviewedBindingIrSha256??null
					, profile: built.profile
					, targets: built.targets
					, cache: options.cache
					, binding: built.bindingIrSha256
					, runtime: built.nativeRuntimeIdentity
					, receipt: sha256(await readFile(join(release,"package-set-receipt.json")))
					, archive: pkg.artifacts[0]};
				assert.equal((await inspectLeanProject(author)).sourceTreeSha256,tree);
			}
			await mkdir(folder,{recursive: true});await retainPackageSetEvidence(release,join(folder,"handoff"));
			for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,f),join(folder,f));
		}
		finally
		{await rm(work,{recursive: true});}
		await assert.rejects(access(work),{code: "ENOENT"});const {row,bytes}=await inspectDeliverySdk(spec,folder,host,route);
		if(repair)
		{
			assert.deepEqual(row,control.rows[releases.length]);assert.deepEqual(capture.archive,row.archive);captures.push(capture);
			console.log(spec.module,pass,route,host,"compiler",hash(capture));
		}
		const trial=await callbackSdkMove(row,bytes,caller,{project,linkSystemApis: suite==="journal"||host==="c",prepareCall: spec.prepareCall,checkEffects: spec.checkEffects,normalize: output=>{assert.equal(output,spec.output[host]);return output;}});
		checkValueTrial(trial,row,suite,row.selected);spec.checkTrial?.(trial);
		await writeFile(join(folder,"trial.json"),canonicalJson(trial),{flag: "wx"});releases.push(row);trials[pass].push(trial);
		if(pass==="second")
		{assert.deepEqual(row,rows[releases.length-1],"Independent SDK release changed");await rm(join(folder,"handoff",row.archive.path));}
		clean();console.log(spec.module,pass,route,host,"verified",hash({row,trial}));
	}
	if(pass==="first")rows.push(...releases);
}
if(preflight)console.log("Verified four",spec.module,"author/host inputs, the independently specified API, both pinned callers and CMake projects");
else
{
	assert.equal(new Set(Object.values(roots).flat()).size,8);deliveryPositions(spec,rows,trials);
	const c=canonicalJson({product,verifier,roots,rows,trials: Object.fromEntries(Object.entries(trials).map(([k,v])=>[k,v.map(hash)])),...repair?{captures,captureHash: nativeEffectBuilds(suite,captures,rows,control)}:{}});
	await writeFile(join(out,"comparison.json"),c,{flag: "wx"});console.log(spec.module+" paired",sha256(c));
}

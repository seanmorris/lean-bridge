/** @file Build and deploy stock effect SDKs twice per host and author; check the original downstream clients after a move. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {nestedProduct as product} from "./lib/successor-native-nested.mjs";
import {deliveryPositions,inspectDeliverySdk} from "./lib/successor-effect-sdk.mjs";
import {journalSpec} from "./lib/successor-journal-sdk.mjs";
import {pulseSpec} from "./lib/successor-pulse-sdk.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";

const [checkout,dest,suite="pulse",...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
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
		const {caller,project}=spec.client(host,read);roots[pass].push(sha256(work));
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
			assert.equal((await inspectLeanProject(author)).sourceTreeSha256,spec.trees[host][route]);if(preflight)continue;
			console.log(spec.module,pass,route,host,"started",roots[pass].at(-1));
			await buildCanonicalProject({projectRoot: author,outputRoot: release,targets: [host],environment: nativeFixtureEnvironment([host]),cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			await mkdir(folder,{recursive: true});await retainPackageSetEvidence(release,join(folder,"handoff"));
			for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,f),join(folder,f));
		}
		finally
		{await rm(work,{recursive: true});}
		await assert.rejects(access(work),{code: "ENOENT"});const {row,bytes}=await inspectDeliverySdk(spec,folder,host,route);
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
	const c=canonicalJson({product,verifier,roots,rows,trials: Object.fromEntries(Object.entries(trials).map(([k,v])=>[k,v.map(hash)]))});
	await writeFile(join(out,"comparison.json"),c,{flag: "wx"});console.log(spec.module+" paired",sha256(c));
}

/** @file Build Pulse twice on each author/host pair and execute the original downstream apps through both stock link interfaces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {nestedProduct as product} from "./lib/successor-native-nested.mjs";
import {pulseReview} from "./lib/successor-pulse-contract.mjs";
import {inspectPulseSdk,pulseClient,pulseOutput,pulsePositions,pulseTrees} from "./lib/successor-pulse-sdk.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";

const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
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
		const work=await mkdtemp(join(tmpdir(),"pulse-stock-")),author=join(work,"author"),release=join(work,"release"),folder=join(out,pass,route,host);
		const {caller,project}=pulseClient(host,read);roots[pass].push(sha256(work));
		try
		{
			await mkdir(author);const fixture="tests/fixtures/c-lean-tasks/";
			for(const file of ["Pulse.lean","lean-toolchain","lakefile.toml","lean-bridge.exports.json"])
			{
				let b=read(fixture+file);
				if(file==="lean-bridge.exports.json"&&host==="cpp")
				{const c=JSON.parse(b);c.targets.cpp={name: "pulse",version: "1.0.0"};b=canonicalJson(c);}
				await writeFile(join(author,file),b,{flag: "wx"});
			}
			if(route==="reviewed")await writeFile(join(author,"pulse.binding-ir.json"),canonicalJson(pulseReview()),{flag: "wx"});
			assert.equal((await inspectLeanProject(author)).sourceTreeSha256,pulseTrees[host][route]);if(preflight)continue;
			console.log("Pulse",pass,route,host,"started",roots[pass].at(-1));
			await buildCanonicalProject({projectRoot: author,outputRoot: release,targets: [host],environment: nativeFixtureEnvironment([host]),cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			await mkdir(folder,{recursive: true});await retainPackageSetEvidence(release,join(folder,"handoff"));
			for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,f),join(folder,f));
		}
		finally
		{await rm(work,{recursive: true});}
		await assert.rejects(access(work),{code: "ENOENT"});const {row,bytes}=await inspectPulseSdk(folder,host,route);
		const trial=await callbackSdkMove(row,bytes,caller,{project,linkSystemApis: host==="c",normalize: output=>{assert.equal(output,pulseOutput[host]);return output;}});
		checkValueTrial(trial,row,"pulse",row.selected);
		await writeFile(join(folder,"trial.json"),canonicalJson(trial),{flag: "wx"});releases.push(row);trials[pass].push(trial);
		if(pass==="second")
		{assert.deepEqual(row,rows[releases.length-1],"Independent SDK release changed");await rm(join(folder,"handoff",row.archive.path));}
		clean();console.log("Pulse",pass,route,host,"verified",hash({row,trial}));
	}
	if(pass==="first")rows.push(...releases);
}
if(preflight)console.log("Verified four Pulse authors, the independent API, both public clients and both original CMake projects");
else
{
	assert.equal(new Set(Object.values(roots).flat()).size,8);pulsePositions(rows,trials);
	const c=canonicalJson({product,verifier,roots,rows,trials: Object.fromEntries(Object.entries(trials).map(([k,v])=>[k,v.map(hash)]))});
	await writeFile(join(out,"comparison.json"),c,{flag: "wx"});console.log("Pulse paired",sha256(c));
}

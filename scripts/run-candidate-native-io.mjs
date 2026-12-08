/** @file Build each IO handoff twice; run source-free downstream consumers against each original. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile,mkdir,mkdtemp,open,readFile,readdir,realpath,rm,symlink,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { checkNativeIoPass,ioRoutes,nativeIoSuites,workshopTitle } from "./lib/candidate-native-io.mjs";
import { checkCorpusTap,corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [checkout,suite,dest,...extra]=process.argv.slice(2);assert.ok(!!dest && Object.hasOwn(nativeIoSuites,suite) && !extra.length);
const cwd=await realpath(checkout),output=resolve(dest),target=nativeIoSuites[suite],workshop=suite.startsWith("workshop-");
process.chdir(cwd);const git=(...a)=>execFileSync("git",a,{cwd}),original=p=>git("show",corpusCandidate+":"+p),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);clean();await mkdir(output);
const version=(tool,args)=>execFileSync(tool,args,{encoding: "utf8"}).trim(),toolchain={node: process.version,lean: version("lean",["--version"]),cc: version("cc",["--version"]),cxx: version("c++",["--version"]),cmake: version("cmake",["--version"]),glibc: version("getconf",["GNU_LIBC_VERSION"])};
assert.match(toolchain.lean,/version 4\.32\.2\b/u);assert.equal(toolchain.glibc,"glibc 2.39");
if(target==="pypi")
{
	toolchain.python=version(process.env.LEAN_BRIDGE_PYTHON,["--version"]);assert.equal(toolchain.python,suite.endsWith("311") ? "Python 3.11.18" : "Python 3.12.16");
}
if(target==="cargo")
{
	toolchain.rust=version(process.env.LEAN_BRIDGE_RUSTC,["--version"]);toolchain.cargo=version(process.env.LEAN_BRIDGE_CARGO,["--version"]);assert.match(toolchain.rust,/^rustc 1\.90\.0 /u);assert.match(toolchain.cargo,/^cargo 1\.90\.0 /u);
}
await writeFile(join(output,"toolchain.json"),canonicalJson(toolchain),{flag: "wx"});
const helper=name=>import(pathToFileURL(join(cwd,"tests/helpers/"+name+".mjs")));
const {retainPackageSetEvidence}=await helper("package-set"),{sample}=await helper("native-sync-handoffs");
const {buildEffectHandoffs}=await helper("native-effect-packages"),{runEffectConsumers}=await helper("native-effect-consumers");
const phases=["first","second"],routes=ioRoutes(suite);let baseline;
for(const pass of phases)
{
	const dir=join(output,pass),scratch=await mkdtemp(join(tmpdir(),"lb-io-publisher-"));
	try
	{
		await mkdir(dir);const staged=join(dir,"handoffs"),publisher=join(scratch,"publisher"),deployment=join(scratch,"consumer");
		await mkdir(publisher);await mkdir(staged);await mkdir(deployment);
		const variable="LEAN_BRIDGE_"+target.toUpperCase()+"_HOST_",env={...process.env,TMPDIR: scratch};
		for(const k of Object.keys(env)) if(k==="NODE_TEST_CONTEXT" || /^LEAN_BRIDGE_(?:C|CPP)_HOST_/u.test(k)) delete env[k];
		if(target==="cpp") env.LEAN_BRIDGE_CPP_HOST_TEST="1";
		const runWorkshop=async (phase,extraEnv)=>{
			const tap=join(dir,phase+".tap"),fd=await open(tap,"wx");
			try
			{
				execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","tests/helpers/c-host-packages.mjs"],{cwd,env: {...env,...extraEnv},stdio: ["ignore",fd.fd,fd.fd]});
			}
			catch(error)
			{console.error((await readFile(tap,"utf8")).slice(-5000));throw error;}
			finally
			{await fd.close();}
			checkCorpusTap(await readFile(tap,"utf8"),workshopTitle(target,phase));
		};
		console.log(suite,pass,"build started");let generated;
		if(workshop)
		{
			await runWorkshop("build",{[variable+"HANDOFFS"]: publisher,[variable+"ERROR_OUTPUT"]: join(dir,"build-observations")});
			const children=await readdir(publisher);assert.equal(children.length,1);assert.match(children[0],/^(?:c|cpp)-host-releases-[a-zA-Z0-9]+$/u);
			generated=join(publisher,children[0]);
		}
		else
		{
			await buildEffectHandoffs(publisher,target,env,sample);generated=join(publisher,target);
		}
		for(const route of routes)
		{
			const src=workshop ? join(generated,route) : join(generated,route,"handoff"),copy=join(staged,route);
			await retainPackageSetEvidence(src,copy);
			for(const f of ["binding-ir.json","host-export-evidence.json"]) await copyFile(join(src,f),join(copy,f),constants.COPYFILE_EXCL);
		}
		// Only this fresh pass's publisher tree is removed. Consumers receive the verified archives.
		await rm(publisher,{recursive: true});console.log(suite,pass,"relocated consumers started");let observed;
		if(workshop)
		{
			const result=join(dir,"replay-observations");
			await runWorkshop("replay",{[variable+"REPLAY"]: staged,[variable+"ERROR_OUTPUT"]: result});
			observed={};for(const r of ["ordinary","reviewed"])
			{
				const file=r+".json",raw=await readFile(join(result,file));assert.deepEqual(raw,await readFile(join(dir,"build-observations",file)));observed[r]=JSON.parse(raw);
			}
		}
		else
		{
			// The original Journal helper expects TARGET/ROUTE/handoff; use a new
			// namespace with links to the retained packages, never to author builds.
			const layout=join(scratch,"release");
			for(const route of routes)
			{
				const parent=join(layout,target,route);await mkdir(parent,{recursive: true});await symlink(join(staged,route),join(parent,"handoff"),"dir");
			}
			observed=await runEffectConsumers(deployment,layout,target,env,sample);
		}
		await writeFile(join(dir,"observations.json"),canonicalJson(observed),{flag: "wx"});
		const facts=await checkNativeIoPass(dir,suite,original);
		if(pass==="first") baseline=facts;
		else
		{
			assert.deepEqual(facts,baseline,"Independent IO builds or installed executions disagree");
			for(const row of facts.routes) for(const a of row.artifacts) await unlink(join(staged,row.route,a.path));
			assert.deepEqual(await checkNativeIoPass(dir,suite,original,join(output,"first")),baseline);
		}
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}
clean();const comparison=canonicalJson({candidate: corpusCandidate,verifier: process.env.GITHUB_SHA,toolchain: sha256(canonicalJson(toolchain)),...baseline});
await writeFile(join(output,"comparison.json"),comparison,{flag: "wx"});console.log(suite+" checked: "+sha256(comparison));

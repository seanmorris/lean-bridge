/** @file Observe the unchanged installed C-family caller, then run it from two source-free deployments. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access,link,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { nativeArtifactPaths,verifyNativeFiles } from "../../src/build/native-artifacts.mjs";

const env={PATH: "/unavailable",LC_ALL: "C",CC: "/unavailable",CXX: "/unavailable",LEAN_BRIDGE_LEAN_PREFIX: "/unavailable",LEAN_BRIDGE_NATIVE_ROOT: "/unavailable"};
const invoke=(cmd,args,cwd,environment=env)=>{
	const r=spawnSync(cmd,args,{cwd,env: environment,encoding: "utf8",timeout: 180000});
	if(r.error) throw r.error;
	assert.equal(r.status,0,cmd+" "+r.stderr); assert.equal(r.stderr,""); return r.stdout;
};

/**
 * Do not alter the original executable or configuration. Compile the same original
 * source against the installed public headers, using a relative runpath for autonomous relocation.
 *
 * @param options - Arguments supplied by the candidate to installCopiedConsumer.
 * @param observed - Result of the unchanged installed test.
 * @param folder - Retained evidence for one build pass.
 */
export async function observeCFamilyConsumer(options,observed,folder)
{
	const {profile,consumer,handoff,packages}=options; assert.ok(["c","cpp"].includes(profile));
	const [pkg]=packages; assert.equal(packages.length,1); assert.equal(pkg.target,profile); assert.equal(pkg.artifacts.length,1);
	const root=join(consumer,profile);
	const bytes=await readFile(join(root,"consumer."+profile));
	const receipt=await readFile(join(handoff,"package-set-receipt.json")),dirs=[];
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const d=join(folder,route); const existing=await readFile(join(d,"handoff/package-set-receipt.json")).catch(e=>{if(e.code!=="ENOENT") throw e;});
		if(existing?.equals(receipt)) dirs.push(d);
	}
	assert.equal(dirs.length,1); const [dir]=dirs;
	const prefix=pkg.name==="callables-api" ? "callables" : pkg.name;
	const trace=await captureCFamilyDeployment(options,observed,await readFile(join(dir,"model.json")),prefix);
	await writeFile(join(dir,profile+"-caller."+profile),bytes,{flag: "wx"});
	await writeFile(join(dir,profile+"-relocation.json"),canonicalJson(trace),{flag: "wx"});
}
/**
 * Verify the package tree and resolve the shipped libraries from both autonomous installations.
 *
 * @param options - Original source-free consumer and selected component package.
 * @param observed - Original installed caller receipt.
 * @param model - Compiler model retained from this release.
 * @param prefix - Public header and ELF library stem expected by the source.
 */
export async function captureCFamilyDeployment(options,observed,model,prefix)
{
	const {profile,consumer,packages}=options;assert.ok(["c","cpp"].includes(profile));assert.equal(packages.length,1);
	const [pkg]=packages;assert.equal(pkg.target,profile);assert.equal(pkg.artifacts.length,1);assert.match(prefix,/^[A-Za-z0-9_-]+$/u);
	const root=join(consumer,profile),installed=join(root,pkg.name+"-"+pkg.version+"-"+profile);
	const sourceFile="consumer."+profile,source=sha256(await readFile(join(root,sourceFile)));
	assert.equal(source,observed.consumerSha256);assert.equal(observed.command,join(root,"consumer"));
	const manifest=await readFile(join(installed,"lean-bridge-package.json")),m=JSON.parse(manifest);
	assert.deepEqual(await nativeArtifactPaths(installed),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
	await verifyNativeFiles(installed,m.files); assert.equal(m.runtimeIdentity,pkg.runtimeIdentity);
	assert.deepEqual(await readFile(join(installed,"share/lean-bridge/component/model.json")),model);
	const header=m.files["include/"+prefix+(profile==="c" ? ".h" : ".hpp")].sha256;
	const compiler=profile==="c" ? "/usr/bin/cc" : "/usr/bin/c++",pcdir=join(installed,"lib/pkgconfig");
	const compile={...env,PATH: join(root,"tools"),PKG_CONFIG_LIBDIR: pcdir,PKG_CONFIG_PATH: ""};
	const flags=invoke("/usr/bin/pkg-config",["--cflags","--libs",m.pkgConfig],root,compile).trim().split(/\s+/u);
	const runpath="$ORIGIN/lib",rpaths=flags.filter(f=>f.startsWith("-Wl,-rpath,"));
	assert.equal(rpaths.length,1); assert.equal(await realpath(rpaths[0].slice("-Wl,-rpath,".length)),join(installed,"lib"));
	const scratch=await mkdtemp(join(tmpdir(),"lb-c-family-deploy-"));
	try
	{
		const first=join(scratch,"first"),second=join(scratch,"moved");
		await mkdir(join(first,"lib"),{recursive: true});
		const shipped=Object.keys(m.files).filter(p=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p));
		for(const p of shipped) await link(join(installed,p),join(first,p));
		invoke(compiler,["-std="+(profile==="c" ? "c11" : "c++20"),"-Wall","-Wextra","-Werror","-UNDEBUG",sourceFile,...flags.map(f=>f===rpaths[0] ? "-Wl,-rpath,"+runpath : f),"-o",join(first,"caller")],root,compile);
		const executable=sha256(await readFile(join(first,"caller"))),runs=[];
		assert.match(invoke("/usr/bin/readelf",["-d","caller"],first),/\((?:RUNPATH|RPATH)\)[^\n]*\[\$ORIGIN\/lib\]/u);
		for(const cwd of [first,second])
		{
			if(cwd===second)
			{ await rename(first,second); await assert.rejects(access(first),{code: "ENOENT"}); }
			const resolutions=invoke("/lib64/ld-linux-x86-64.so.2",["--list","./caller"],cwd),libraries=[];
			assert.ok(!resolutions.includes("not found") && !resolutions.includes(installed));
			for(const line of resolutions.split("\n"))
			{
				const match=line.match(/^\s*(\S+) => (\S+) \(/u); if(!match || !shipped.includes("lib/"+match[1])) continue;
				assert.equal(await realpath(match[2]),join(cwd,"lib",match[1])); libraries.push(match[1]);
			}
			assert.ok(libraries.includes("libleanshared.so")); assert.ok(libraries.includes("lib"+prefix+(m.exactIntegers ? "_gmp" : "")+".so"));
			const stdout=invoke(join(cwd,"caller"),[],cwd); assert.equal(sha256(await readFile(join(cwd,"caller"))),executable);
			if(observed.result) assert.deepEqual(JSON.parse(stdout),observed.result);
			else assert.equal(stdout,options.fixture.success+":"+observed.checks+"\n");
			runs.push({relocated: cwd===second,stdout,libraries: libraries.sort()});
		}
		const trace={
			profile,archive: pkg.artifacts[0].sha256,source,runtime: m.runtimeIdentity
			, binding: m.bindingIrSha256,manifest: sha256(manifest)
			, fileSet: sha256(canonicalJson(m.files)),header,runpath,executable,runs
			, compilerFreeExecution: true
			, compiler: {sha256: sha256(await readFile(compiler)),version: invoke(compiler,["-dumpfullversion","-dumpversion"],root).trim()}
		};
		return trace;
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
}

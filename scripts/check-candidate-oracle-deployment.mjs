/** @file Replay public C11/C++20 callers from an authenticated native-oracle upload, without editing package search paths. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
import {corpusLibraries} from "../tests/fixtures/type-corpus/cases.mjs";
import {corpusCFamilySource} from "../tests/helpers/type-corpus-c-source.mjs";

const [upload,...rest]=process.argv.slice(2);
assert.ok(upload&&!rest.length,"usage: node scripts/check-candidate-oracle-deployment.mjs original-upload.zip");
const zip=resolve(upload),repo=fileURLToPath(new URL("../",import.meta.url));
const dir=join(repo,"docs/evidence/candidate-226b7fe8"),digest=b=>createHash("sha256").update(b).digest("hex");
const ledger=JSON.parse(await readFile(join(dir,"ledger.json")));
const bytes=await readFile(join(dir,"native-oracle-corpus.json"));assert.equal(digest(bytes),ledger.nativeOracle.sha256);
const evidence=JSON.parse(bytes),artifact=evidence.hosted.artifact;assert.equal(evidence.candidate,ledger.candidate);
assert.equal((await stat(zip)).size,artifact.bytes);assert.equal(await deploymentFileHash(zip),artifact.sha256);
const member=(path,hash)=>{
	const b=execFileSync("/usr/bin/unzip",["-p",zip,path],{maxBuffer: 80<<20});assert.equal(digest(b),hash,path);return b;
};
const helperPath="tests/fixtures/type-corpus/consumers/c-family.h";
const helper=await readFile(join(repo,helperPath));
// This is the SHA-256 of candidate Git blob d2873b3d76a36488f53cb8bfc79b1ed4fbd3742f.
assert.equal(digest(helper),"27088f9c3fa70ccec3503d81378210cd3b852f06ec9271a9081a9888ac3d0469");
const off={LANG: "C",LC_ALL: "C",PATH: "/no-author-tools"},build={...off,PATH: "/usr/bin:/bin"};
const run=(bin,args,cwd,env=build)=>execFileSync(bin,args,{cwd,env,encoding: "utf8",maxBuffer: 4<<20,timeout: 120000});
const trials=[];
for(const library of corpusLibraries)for(const route of ["ordinary-source","reviewed-ir"])
{
	const [accepted]=evidence.accepted.filter(a=>a.library===library.id&&a.route===route);assert.ok(accepted);
	const base=library.id+"/"+route,runs=JSON.parse(member(base+"/runs.json",accepted.runs));
	const receipt=i=>JSON.parse(member(base+"/release-"+i+"/package-set-receipt.json",accepted.receipt));
	const first=receipt(0);assert.deepEqual(receipt(1),first);
	for(const profile of ["c","cpp"])
	{
		const pkg=first.packages.find(p=>p.target===profile),a=accepted.archives.find(p=>p.target===profile);
		assert.deepEqual(pkg.artifacts,[a.archive]);assert.equal(pkg.runtimeIdentity,a.runtime);
		const original=runs.find(r=>r.profile===profile),historical=original.cFamily,source=corpusCFamilySource(library,profile);
		assert.equal(digest(source),historical.consumerSourceSha256);
		const {hostVersion,...expected}=original.observation;assert.ok(hostVersion);
		expected.results=expected.results.filter(x=>x.status!=="rejected-at-compile-time");
		const root=await mkdtemp(join(tmpdir(),"corpus-move-")),prefix=join(root,"prefix"),moved=join(root,"moved");
		try
		{
			const blob=member("blobs/"+a.archive.sha256,a.archive.sha256);
			assert.equal(blob.length,a.archive.bytes);const tar=join(root,"input.tgz");await writeFile(tar,blob);
			const stem=pkg.name+"-"+pkg.version+"-"+profile;
			run("/usr/bin/tar",["-xzf",tar,"--no-same-owner","--no-same-permissions"],root);
			assert.deepEqual((await readdir(root)).sort(),["input.tgz",stem].sort());
			await rename(join(root,stem),prefix);await rm(tar);
			const manifest=await readFile(join(prefix,"lean-bridge-package.json"));assert.equal(digest(manifest),historical.packageReceiptSha256);
			const sdk=JSON.parse(manifest);assert.equal(sdk.ecosystem,profile);assert.equal(sdk.runtimeIdentity,a.runtime);
			const pc="lib/pkgconfig/"+sdk.pkgConfig+".pc",cm="lib/cmake/"+sdk.cmakePackage+"/"+sdk.cmakePackage+"Config.cmake";
			assert.equal(await deploymentFileHash(join(prefix,pc)),historical.pkgConfig.manifestSha256);
			assert.equal(await deploymentFileHash(join(prefix,cm)),historical.cmake.manifestSha256);
			const libs=Object.entries(historical.libraries);
			for(const [key,lib] of libs)assert.equal(await deploymentFileHash(join(prefix,key)),lib.sha256);
			const src=join(root,"src"),cwd=join(root,"cwd");await mkdir(src);await mkdir(cwd);
			const cpp=profile==="cpp",file="main."+profile,lang=cpp?"CXX":"C",compiler=cpp?"/usr/bin/c++":"/usr/bin/cc";
			await writeFile(join(src,file),source);await writeFile(join(src,"c-family.h"),helper);
			const config={...build,PKG_CONFIG_LIBDIR: join(prefix,"lib/pkgconfig")};
			const flags=run("/usr/bin/pkg-config",["--cflags","--libs",sdk.pkgConfig],cwd,config).trim().split(/\s+/u);
			await mkdir(join(prefix,"bin"),{recursive: true});
			run(compiler,["-std="+(cpp?"c++20":"c11"),"-Wall","-Wextra","-Werror","-UNDEBUG",join(src,file),...flags,"-o",join(prefix,"bin/pkg-consumer")],cwd);
			await writeFile(join(src,"CMakeLists.txt"),[
				"cmake_minimum_required(VERSION 3.20)"
				, "project(Corpus LANGUAGES "+lang+")"
				, "find_package("+sdk.cmakePackage+" "+pkg.version+" EXACT CONFIG REQUIRED)"
				, "add_executable(consumer "+file+")"
				, "target_link_libraries(consumer PRIVATE "+sdk.cmakeTarget+")"
				, "target_compile_options(consumer PRIVATE -Wall -Wextra -Werror -UNDEBUG)"
				, "set_target_properties(consumer PROPERTIES "+lang+"_STANDARD "+(cpp?"20":"11")+" "+lang+"_EXTENSIONS OFF)"
				, "install(TARGETS consumer RUNTIME DESTINATION bin)"
				, ""
			].join("\n"));
			run("/usr/bin/cmake",["-S",src,"-B","build","-DCMAKE_PREFIX_PATH="+prefix,"-DCMAKE_"+lang+"_COMPILER="+compiler],root);
			run("/usr/bin/cmake",["--build","build","--parallel","1"],root);
			run("/usr/bin/cmake",["--install","build","--prefix",prefix],root);
			const observe=async(bin,installed)=>{
				const elf=run("/usr/bin/readelf",["-dW",bin],cwd,off);
				const search=[...elf.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1].replaceAll(root,"<trial>"));
				const x=spawnSync(bin,[],{cwd,env: off,encoding: "utf8",timeout: 30000,maxBuffer: 4<<20});assert.ifError(x.error);assert.equal(x.signal,null);
				if(x.status!==0)
				{
					const m=/error while loading shared libraries: ([\w.-]+): cannot open shared object file/u.exec(x.stderr);
					assert.equal(x.status,127,x.stderr);assert.equal(x.stdout,"");assert.ok(m,x.stderr);
					assert.ok(libs.some(([key])=>basename(key)===m[1]));
					return {outcome: "missing-packaged-library",library: m[1],search};
				}
				assert.deepEqual(JSON.parse(x.stdout),expected);assert.equal(x.stderr,"");
				const trace=run("/lib64/ld-linux-x86-64.so.2",["--list",bin],cwd,off);
				const loaded=new Map([...trace.matchAll(/^\s*(\S+) => (\S+) \(/gmu)].map(m=>[m[1],m[2]]));
				for(const [key] of libs)assert.equal(await realpath(loaded.get(basename(key))),join(installed,key),key);
				return {outcome: "matched",results: expected.results.length,errors: expected.errors.length,observation: digest(JSON.stringify(expected)),search};
			};
			const before=async(dir)=>({pkgConfig: await observe(join(dir,"bin/pkg-consumer"),dir),cmakeInstall: await observe(join(dir,"bin/consumer"),dir)});
			const hashes=async(dir)=>Promise.all(["pkg-consumer","consumer"].map(n=>deploymentFileHash(join(dir,"bin",n))));
			const control=await observe(join(root,"build/consumer"),prefix);assert.equal(control.outcome,"matched");
			const originalHashes=await hashes(prefix),installed=await before(prefix);
			await rm(src,{recursive: true});await rm(join(root,"build"),{recursive: true});await rename(prefix,moved);
			assert.deepEqual(await hashes(moved),originalHashes);const relocated=await before(moved);
			const result={library: library.id,route,profile,archive: a.archive.sha256,packageSet: accepted.receipt,runs: accepted.runs,source: historical.consumerSourceSha256,unchangedExecutables: true,control,installed,relocated};
			trials.push(result);console.error(base+"/"+profile+": installed "+installed.pkgConfig.outcome+"/"+installed.cmakeInstall.outcome+"; moved "+relocated.pkgConfig.outcome+"/"+relocated.cmakeInstall.outcome);
		}
		finally
		{
			await rm(root,{recursive: true,force: true});
		}
	}
}
assert.equal(trials.length,8);
const version=(bin,args)=>run(bin,args,repo).trim().split("\n")[0];
const host={libc: version("/usr/bin/getconf",["GNU_LIBC_VERSION"]),cc: version("/usr/bin/cc",["--version"]),cpp: version("/usr/bin/c++",["--version"]),cmake: version("/usr/bin/cmake",["--version"]),pkgConfig: version("/usr/bin/pkg-config",["--version"])};
console.log(JSON.stringify({candidate: evidence.candidate,upload: artifact.sha256,helper: digest(helper),host,trials},null,2));
if(trials.some(t=>[t.installed,t.relocated].some(s=>[s.pkgConfig,s.cmakeInstall].some(x=>x.outcome!=="matched"))))process.exitCode=2;

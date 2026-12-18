/** @file Compare unmodified package metadata and normal CMake linking policies on the original installed caller. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";

/**
 * List only package integration modes available for the selected public language.
 *
 * @param p - C, C++ or WIT/WASI.
 */
export const linkageModes=p=>p==="wit-wasi"?["pkg-config","cmake-pkg-origin"]:["pkg-config","cmake-default","cmake-origin"];
/**
 * No program-specific libraries or absolute paths appear in this CMake project. Link using the interface
 * shipped by the package; BUILD_RPATH_USE_ORIGIN is a general CMake option in two named comparisons.
 *
 * @param p - Consumer language.
 * @param mode - Package integration being measured.
 */
export function linkageProject(p,mode)
{
	assert.ok(["c","cpp","wit-wasi"].includes(p) && linkageModes(p).includes(mode) && mode!=="pkg-config");
	const lang=p==="cpp"?"CXX":"C",wit=p==="wit-wasi";
	const lines=["cmake_minimum_required(VERSION 3.22)","project(Downstream LANGUAGES "+lang+")"];
	if(wit) lines.push("find_package(PkgConfig REQUIRED)","pkg_check_modules(Host REQUIRED IMPORTED_TARGET host-null-demo-wit)");
	else lines.push("find_package(LeanBridgeHostNullDemo CONFIG REQUIRED)");
	lines.push("add_executable(consumer consumer."+systemsHostNull[p].ext+")","target_compile_options(consumer PRIVATE -UNDEBUG)");
	lines.push("target_link_libraries(consumer PRIVATE "+(wit?"PkgConfig::Host":"LeanBridge::host_null_demo")+")","");
	return lines.join("\n");
}
const call=(command,args,cwd,env,stage)=>{
	const r=spawnSync(command,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20});
	assert.ifError(r.error);assert.equal(r.signal,null);return {stage,code: r.status,stdout: r.stdout,stderr: r.stderr};
};
const ok=r=>{assert.equal(r.code,0,r.stage+": "+r.stderr.slice(-3000));return r.stdout;};
const dynamic=(binary,cwd,env)=>ok(call("/usr/bin/readelf",["-dW",binary],cwd,env,"read dynamic section")).split("\n").flatMap(l=>{
	const m=l.match(/\((NEEDED|RPATH|RUNPATH)\).*?\[(.*?)\]/u);return m?[[m[1],m[2]]]:[];
});
/**
 * Verify each archive and use only its public metadata. Run from an unrelated directory to avoid
 * accidental success through the current working directory. An unaided failing result is retained.
 *
 * @param opts - Previously verified original handoff and application sources.
 * @param opts.cwd - Pinned candidate checkout.
 * @param opts.handoff - Original package handoff.
 * @param opts.receipt - Verified package-set receipt.
 * @param opts.source - Reader of immutable public callers.
 * @param opts.data - Closed archive inventory.
 */
export async function auditSystemsLinkage({cwd,handoff,receipt,source,data})
{
	const {verifyFinContainerEdgeArchiveClosure,verifyFinContainerEdgeFileClosure}=await import(pathToFileURL(join(cwd,"tests/helpers/fin-container-edge-closure.mjs")).href),out={};
	for(const p of ["c","cpp","wit-wasi"])
	{
		const pkg=receipt.packages.find(x=>x.target===p),[a]=pkg.artifacts,archive=join(handoff,a.path),pack=pkg.name+"-"+pkg.version+"-"+p;
		const leaf="consumer."+systemsHostNull[p].ext,output="host-null-"+p+":"+systemsHostNull[p].checks+"\n";out[p]={};
		for(const mode of linkageModes(p))
		{
			const tmp=await mkdtemp(join(tmpdir(),"lb-linkage-")),src=join(tmp,"source"),app=join(tmp,"app"),build=join(app,"build"),moved=join(tmp,"moved"),elsewhere=join(tmp,"unrelated-cwd"),prefix=join(build,"packages"),installed=join(prefix,pack);
			const runtime={LANG: "C",LC_ALL: "C",PATH: "/unavailable"},env={...runtime,PATH: "/usr/bin:/bin",HOME: elsewhere,PKG_CONFIG_PATH: "",PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig")};
			const normalize=s=>s.replaceAll(tmp,"<application>"),result=r=>({code: r.code,stdout: normalize(r.stdout),stderr: normalize(r.stderr)});
			try
			{
				await mkdir(src);await mkdir(prefix,{recursive: true});await mkdir(elsewhere);await writeFile(join(src,leaf),source(p),{flag: "wx"});
				ok(call("/usr/bin/tar",["-xzf",archive,"--no-same-owner","-C",prefix],elsewhere,env,"unpack"));
				const receiptPath="lean-bridge-package.json",receiptBytes=await readFile(join(installed,receiptPath)),manifest=JSON.parse(receiptBytes);
				const closure=await verifyFinContainerEdgeArchiveClosure({profile: p,installed,receiptPath,archive,archiveSha256: a.sha256});
				assert.deepEqual(closure,{receiptSha256: data[p].inner,packageFileSetSha256: data[p].fileSet});
				const pc=p==="wit-wasi"?"host-null-demo-wit":manifest.pkgConfig;
				const pcFlags=ok(call("/usr/bin/pkg-config",["--cflags","--libs",pc],elsewhere,env,"read public pkg-config flags")).trim();
				const program=join(build,"consumer");let compiled,cmake=null;
				if(mode==="pkg-config")
					compiled=call(p==="cpp"?"/usr/bin/c++":"/usr/bin/cc",[p==="cpp"?"-std=c++20":"-std=c11","-Wall","-Wextra","-Werror","-UNDEBUG",join(src,leaf),...pcFlags.split(/\s+/u),"-o",program],elsewhere,env,"compile");
				else
				{
					cmake=linkageProject(p,mode);await writeFile(join(src,"CMakeLists.txt"),cmake,{flag: "wx"});
					const config=call("/usr/bin/cmake",["-S",src,"-B",build,"-DCMAKE_PREFIX_PATH="+installed,...mode.endsWith("-origin")?["-DCMAKE_BUILD_RPATH_USE_ORIGIN=ON"]:[]],elsewhere,env,"configure");
					compiled=config.code===0?call("/usr/bin/cmake",["--build",build,"--parallel","1"],elsewhere,env,"compile"):config;
				}
				const entry={archive: a.sha256,caller: sha256(source(p)),metadata: sha256(await readFile(join(installed,"lib/pkgconfig/"+pc+".pc"))),pcFlags: normalize(pcFlags),project: cmake?sha256(cmake):null,closure};
				if(compiled.code!==0)
				{
					assert.notEqual(mode,"pkg-config",compiled.stderr);
					out[p][mode]={...entry,failedStage: compiled.stage,diagnostic: result(compiled)};
					console.log(p+" "+mode+": "+compiled.stage+" failed");continue;
				}
				const first=result(call(program,[],elsewhere,runtime,"original"));assert.deepEqual(first,{code: 0,stdout: output,stderr: ""});
				const linked=dynamic(program,elsewhere,env).map(([k,v])=>[k,normalize(v)]),executable=sha256(await readFile(program));
				// Discard CMake caches, objects and all sources. Move only the original public executable and package directory.
				for(const n of await readdir(build)) if(!["packages","consumer"].includes(n)) await rm(join(build,n),{recursive: true});
				await rm(src,{recursive: true});await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});
				const after=join(moved,relative(app,program)),closureAfter=await verifyFinContainerEdgeFileClosure({installed: join(moved,relative(app,installed)),receiptPath,receiptBytes});assert.deepEqual(closure,closureAfter);
				assert.equal(sha256(await readFile(after)),executable);
				const relocated=result(call(after,[],elsewhere,runtime,"relocated"));if(relocated.code===0) assert.deepEqual(relocated,first);
				out[p][mode]={...entry,executable,linked,first,relocated};console.log(p+" "+mode+" moved without loader overrides: "+relocated.code);
			}
			finally
			{await rm(tmp,{recursive: true});}
		}
	}
	return out;
}

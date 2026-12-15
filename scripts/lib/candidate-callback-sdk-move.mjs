/** @file Install unchanged C11/C++20 test applications using only the two interfaces advertised by the SDK. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {access,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,relative} from "node:path";
import {deploymentFileHash} from "./candidate-deployment-digest.mjs";

const off={LANG: "C",LC_ALL: "C",PATH: "/no-author-tools"},build={...off,PATH: "/usr/bin:/bin",MAKEFLAGS: "-j1"};
/**
 * Identify the exact bytes of a caller, release or observation.
 *
 * @param b - File bytes or UTF-8 output.
 */
export const callbackBytes=b=>createHash("sha256").update(b).digest("hex");
const cmd=(bin,args,cwd,env)=>spawnSync(bin,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20});
// The loader normally writes to stderr. Keep its output separate so even a
// zero-exit diagnostic from an application finalizer invalidates this run.
const traceClient=async(bin,cwd,root,stdout)=>{
	const dir=await mkdtemp(join(root,"loader-"));
	try
	{
		const traced=cmd(bin,[],cwd,{...off,LD_DEBUG: "libs",LD_DEBUG_OUTPUT: join(dir,"trace")});
		assert.ifError(traced.error);
		assert.deepEqual([traced.status,traced.signal,traced.stdout],[0,null,stdout]);
		assert.equal(traced.stderr,"");
		const name="trace."+traced.pid;
		assert.deepEqual(await readdir(dir),[name]);
		const path=join(dir,name),info=await lstat(path);
		assert.ok(info.isFile()&&info.size>0&&info.size<=(4<<20),"Missing or oversized loader trace");
		return await readFile(path,"utf8");
	}
	finally
	{
		await rm(dir,{recursive: true,force: true});
	}
};
const sourceName=profile=>{
	assert.ok(["c","cpp","wit-wasi"].includes(profile),"Unsupported stock consumer: "+profile);
	return profile==="cpp"?"consumer.cpp":"consumer.c";
};
const ok=(bin,args,cwd,env=build)=>{
	const t=cmd(bin,args,cwd,env);assert.ifError(t.error);assert.equal(t.signal,null);assert.equal(t.status,0,bin+": "+t.stderr);return t.stdout;
};
/**
 * Build the same unchanged caller once through each published interface.
 *
 * @param app - Private application project.
 * @param sdk - Installed package prefix.
 * @param m - Validated package manifest.
 * @param profile - C or C++.
 * @param callbacks - Link the system thread and loader APIs used by the callback caller.
 * @param project - Optional pinned original CMake project and its executable target.
 * @param pair - Second package and link order for the two-package Workshop application.
 * @param [units] - Extra unchanged translation units and host defines for a multi-file client.
 * @param [ownerSanitizer] - Also build the full public C++ ownership caller with address and UB sanitizers.
 */
export async function compileSdkClient(app,sdk,m,profile,callbacks,project,pair,units,ownerSanitizer=false)
{
	const cpp=profile==="cpp",file=sourceName(profile),standard=cpp?20:11,lang=cpp?"CXX":"C";
	if(pair)assert.deepEqual(pair.toSorted(),["peer","workshop"]);
	const files=[file,...units?.files??[]],defines=units?.defines??[];
	if(units)
	{
		assert.ok(!pair&&!project);assert.equal(files.length,new Set(files).size);
		for(const name of files)assert.match(name,cpp?/^[a-z][a-z0-9-]*\.cpp$/u:/^[a-z][a-z0-9-]*\.c$/u);
		assert.deepEqual(defines,cpp?[]:[profile==="wit-wasi"?"TARIFF_WIT":"TARIFF_NATIVE_C"]);
	}
	const flags=ok("/usr/bin/pkg-config",["--cflags","--libs",...(pair??[m.pkgConfig])],app,{...build,PKG_CONFIG_LIBDIR: join(sdk,"lib/pkgconfig")});
	const args=JSON.parse(ok("/usr/bin/python3",["-c","import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))",flags],app));
	await mkdir(join(sdk,"bin"),{recursive: true});
	if(ownerSanitizer)
	{
		assert.ok(cpp&&!pair&&!project&&!units&&!callbacks);
		ok("/usr/bin/c++",["-std=c++20","-UNDEBUG","-Wall","-Wextra","-Werror","-O1","-g","-fsanitize=address,undefined","-fno-omit-frame-pointer","-no-pie",file,...args,"-o",join(sdk,"bin/ownership-asan")],app);
	}
	ok(cpp?"/usr/bin/c++":"/usr/bin/cc",["-std="+(cpp?"c++":"c")+standard,"-UNDEBUG","-Wall","-Wextra","-Werror",...pair&&cpp?["-DCHECK_COPIED_MEMBERS=1"]:[],...defines.map(n=>"-D"+n),...files,...args,...(callbacks?["-pthread","-ldl"]:[]),"-o",join(sdk,"bin/pkg")],app);
	for(const v of [m.cmakePackage,m.cmakeTarget])assert.match(v,/^[A-Za-z0-9_:]+$/u);
	const cmake=[
		"cmake_minimum_required(VERSION 3.20)"
		, "project(VerifiedConsumer LANGUAGES "+lang+")"
		, "find_package("+m.cmakePackage+" "+m.version+" EXACT CONFIG REQUIRED)"
		, ...(callbacks?["find_package(Threads REQUIRED)"]:[])
		, "add_executable(config "+files.join(" ")+")"
		, ...defines.length?["target_compile_definitions(config PRIVATE "+defines.join(" ")+")"]:[]
		, "target_compile_options(config PRIVATE -Wall -Wextra -Werror -UNDEBUG)"
		, "target_compile_features(config PRIVATE "+(cpp?"cxx_std_":"c_std_")+standard+")"
		, "target_link_libraries(config PRIVATE "+m.cmakeTarget+(callbacks?" Threads::Threads ${CMAKE_DL_LIBS}":"")+")"
		, "install(TARGETS config RUNTIME DESTINATION bin)"
	];
	if(project)assert.match(project.target,/^[a-z][a-z0-9-]*$/u);
	const cmakeSource=project?project.source+"\nset_target_properties("+project.target+" PROPERTIES OUTPUT_NAME config)\ntarget_compile_options("+project.target+" PRIVATE -UNDEBUG)\ninstall(TARGETS "+project.target+" RUNTIME DESTINATION bin)\n":cmake.join("\n")+"\n";
	await writeFile(join(app,"CMakeLists.txt"),cmakeSource);
	// Some hosted images install Kitware's CMake in /usr/local/bin. Select only
	// the build tool; keep the restricted PATH for its children and for the app.
	let tool="/usr/bin/cmake";
	try
	{await access(tool);}
	catch(error)
	{if(error.code!=="ENOENT")throw error;tool="/usr/local/bin/cmake";}
	const out=join(app,"build");ok(tool,["-S",app,"-B",out,"-DCMAKE_PREFIX_PATH="+sdk,"-DCMAKE_INSTALL_PREFIX="+sdk],app);
	ok(tool,["--build",out,"--parallel","1"],app);ok(tool,["--install",out],app);
}
/**
 * Check public output and the dynamic loader's selected files independently.
 *
 * @param bin - Already built consumer executable.
 * @param sdk - Expected SDK at this stage.
 * @param root - Private trial directory.
 * @param row - Original installed behavior and expected libraries.
 * @param manifest - Authenticated package file hashes.
 * @param stock - Retain actual provider paths and optionally normalize path-bearing output.
 */
export async function observeSdkClient(bin,sdk,root,row,manifest,stock)
{
	// Programs with observable filesystem effects get independent input directories,
	// including pkg-config and CMake consumers executed concurrently at the same stage.
	const cwd=stock?.prepareCall?await mkdtemp(join(root,"unrelated","call-")):join(root,"unrelated");
	if(stock?.prepareCall)await stock.prepareCall(cwd);
	const elf=ok("/usr/bin/readelf",["-dW",bin],cwd,off);
	const search=[...elf.matchAll(/\((RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>({tag: m[1],paths: m[2].replaceAll(root,"<trial>").split(":")}));
	const loader=cmd("/lib64/ld-linux-x86-64.so.2",["--list",bin],cwd,off);assert.ifError(loader.error);assert.equal(loader.signal,null);
	if(loader.status!==0)
	{
		const missing=/error while loading shared libraries: ([\w.-]+): cannot open shared object file/u;
		const lib=missing.exec(loader.stderr)?.[1];assert.ok(row.libraries.includes(lib),loader.stderr);
		const call=cmd(bin,[],cwd,off);assert.ifError(call.error);
		assert.deepEqual([call.status,call.signal,call.stdout,missing.exec(call.stderr)?.[1]],[127,null,"",lib]);
		return {status: "missing-library",exit: 127,library: lib,search};
	}
	const loaded=new Map([...loader.stdout.matchAll(/^[\t ]*(\S+) => (.+?) \(0x[a-f0-9]+\)$/gmu)].map(m=>[m[1],m[2]])),selected={};
	const providers={};
	for(const name of row.libraries)
	{
		assert.ok(loaded.has(name),"Loader did not select "+name+": "+loader.stdout);
		const file=await realpath(loaded.get(name));assert.equal(dirname(file),join(sdk,"lib"),"Loader selected a foreign SDK: "+name);
		if(stock)providers[name]=relative(root,file);
		selected[name]=await deploymentFileHash(file);assert.equal(selected[name],manifest.files["lib/"+name].sha256);
	}
	const call=stock?.runClient?stock.runClient(bin,cwd):cmd(bin,stock?.observeBroker?[join(sdk,"lib/liblean_bridge_native.so")]:[],cwd,stock?.units?{...off,LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"}:off);assert.ifError(call.error);assert.deepEqual([call.status,call.signal,call.stderr],[0,null,""]);
	const stdout=callbackBytes(stock?.normalize?await stock.normalize(call.stdout,sdk):call.stdout);assert.equal(stdout,row.stdout);
	const effects=stock?.checkEffects?{effects: await stock.checkEffects(cwd)}:{};
	const live={};
	if(stock?.traceInitializers)
	{
		const needed=[...elf.matchAll(/\(NEEDED\)\s+Shared library: \[([^\]]+)\]/gu)].map(m=>m[1]).filter(n=>stock.expectedNeeded.includes(n));
		assert.deepEqual(needed,stock.expectedNeeded,"The linked executable does not use the requested component order");live.componentOrder=needed;
		const trace=await traceClient(bin,cwd,root,call.stdout);
		const initialized=[];
		for(const [,path] of trace.matchAll(/^\s*\d+:\s+calling init: (.+)$/gmu))
		{
			const name=basename(path);if(!/^lib(?:lb_|lean)/u.test(name))continue;
			const file=await realpath(path);assert.equal(file,join(sdk,"lib",name));initialized.push(relative(root,file));
		}
		assert.deepEqual(initialized.sort(),Object.values(providers).sort());live.initialized=initialized;
	}
	return {status: "passed",exit: 0,checks: row.checks,stdout,search,selected,...(stock?{providers}:{}),...effects,...live};
}
/**
 * Use trusted original package bytes; no source checkout, runtime-path overrides or relinking after a move.
 *
 * @param row - Hosted receipt for this profile and author route.
 * @param archive - Exact tar.gz bytes.
 * @param caller - Original public caller.
 * @param stock - For value callers, omit callback-specific link libraries, check public stdout,
 * and run the moved binaries again with a byte-identical library set in the original prefix.
 */
export async function callbackSdkMove(row,archive,caller,stock)
{
	assert.equal(callbackBytes(caller),row.caller);assert.equal(callbackBytes(archive),row.archive.sha256);assert.equal(archive.length,row.archive.bytes);
	const fixed=stock?.privateClientPath===true;
	const root=fixed?join(tmpdir(),"callback-sdk-repro"):await mkdtemp(join(tmpdir(),"callback-sdk-"));
	// Each fixed-path replay has its own empty container tmpfs. Never reuse or clean an existing path.
	if(fixed)await mkdir(root,{mode: 0o700});
	const app=join(root,"app"),sdk=join(root,"installed sdk"),moved=join(root,"moved sdk");
	try
	{
		const tar=join(root,"input.tgz");await writeFile(tar,archive,{flag: "wx"});
		ok("/usr/bin/tar",["--no-same-owner","--no-same-permissions","-xzf",tar],root);
		const stem=basename(row.archive.path,".tar.gz");assert.deepEqual((await readdir(root)).sort(),["input.tgz",stem].sort());
		await rename(join(root,stem),sdk);await rm(tar);
		const raw=await readFile(join(sdk,"lean-bridge-package.json"));assert.equal(callbackBytes(raw),row.manifest);
		const manifest=JSON.parse(raw);assert.deepEqual([manifest.ecosystem,manifest.runtimeIdentity,manifest.bindingIrSha256],[row.profile,row.runtime,row.binding]);
		const verify=async dir=>{
			for(const [path,id] of Object.entries(manifest.files))assert.equal(await deploymentFileHash(join(dir,path)),id.sha256,path);
		};
		await verify(sdk);await mkdir(app);await mkdir(join(root,"unrelated"));await writeFile(join(app,sourceName(row.profile)),caller);
		if(stock?.prepareClient)await stock.prepareClient(app);
		await compileSdkClient(app,sdk,manifest,row.profile,!stock||stock.linkSystemApis===true,stock?.project,undefined,stock?.units,stock?.ownerSanitizer);const buildTree=await observeSdkClient(join(app,"build/config"),sdk,root,row,manifest,stock);
		assert.equal(buildTree.status,"passed");await rm(app,{recursive: true});
		const sanitized={};
		const binaries=["pkg","config"],stage=async (dir,phase)=>{
			if(stock?.ownerSanitizer)
			{
				const bin=join(dir,"bin/ownership-asan"),binary=await deploymentFileHash(bin);let baseline;
				const runClient=(exe,cwd)=>{
					const env={...off,ASAN_OPTIONS: "detect_leaks=1:halt_on_error=1",UBSAN_OPTIONS: "halt_on_error=1:print_stacktrace=1",LSAN_OPTIONS: "exitcode=0"};
					const cold=cmd(exe,[],cwd,{...env,LEAN_BRIDGE_OWNED_COLD_ONLY: "1"}),hot=cmd(exe,[],cwd,env);
					for(const t of [cold,hot])
					{
						assert.ifError(t.error);assert.deepEqual([t.status,t.signal],[0,null]);
						assert.doesNotMatch(t.stderr,/ERROR: AddressSanitizer|runtime error:|LeakSanitizer has encountered a fatal error/u);
					}
					assert.equal(cold.stdout,"cold\n");const normalize=s=>s.replace(/==\d+==/gu,"==PID==").replace(/0x[0-9a-f]+/gu,"ADDRESS").replaceAll(root,"<consumer>");
					const observed=normalize(hot.stderr);baseline=normalize(cold.stderr);assert.equal(observed,baseline);
					return {...hot,stderr: ""};
				};
				const call=await observeSdkClient(bin,dir,root,row,manifest,{...stock,runClient});
				assert.equal(call.status,"passed");assert.equal(typeof baseline,"string");sanitized[phase]={binary,cold: "cold\n",baseline,call};
			}
			return Object.fromEntries(await Promise.all(binaries.map(async n=>[n,await observeSdkClient(join(dir,"bin",n),dir,root,row,manifest,stock)])));
		};
		const hashes=async dir=>Promise.all(binaries.map(n=>deploymentFileHash(join(dir,"bin",n))));
		const original=await hashes(sdk),installed=await stage(sdk,"installed");await rename(sdk,moved);await assert.rejects(access(sdk),{code: "ENOENT"});
		assert.deepEqual(await hashes(moved),original);await verify(moved);const relocated=await stage(moved,"relocated");
		const trial={binding: row.binding,receipt: row.receipt,archive: row.archive.sha256,caller: row.caller,manifest: row.manifest,unchangedExecutables: true,buildTree,installed,relocated};
		if(stock?.checkInstalledHeader)trial.controls=await stock.checkInstalledHeader(join(moved,"include"));
		if(stock)
		{
			await writeFile(tar,archive,{flag: "wx"});ok("/usr/bin/tar",["--no-same-owner","--no-same-permissions","-xzf",tar],root);
			await rename(join(root,stem),sdk);await verify(sdk);await rm(tar);
			trial.reoccupied=await stage(moved,"reoccupied");assert.deepEqual(await hashes(moved),original);
			trial.binaries=Object.fromEntries(binaries.map((n,i)=>[n,original[i]]));
			if(fixed)trial.clientBuildDirectory=app;
			if(stock.ownerSanitizer)
			{
				assert.equal(new Set(Object.values(sanitized).map(v=>v.binary)).size,1);trial.sanitized=sanitized;
			}
		}
		return trial;
	}
	finally
	{await rm(root,{recursive: true});}
}

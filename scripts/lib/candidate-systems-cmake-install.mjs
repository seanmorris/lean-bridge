/** @file Test a downstream CMake build, installation, and physical deployment as three separate operations. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";
import {deploymentFileHash} from "./candidate-deployment-digest.mjs";
export {deploymentFileHash};

const offline={LANG: "C",LC_ALL: "C",PATH: "/no-build-tools"};
const command=(bin,args,cwd,env)=>{
	const x=spawnSync(bin,args,{cwd,env,encoding: "utf8",timeout: 120000,maxBuffer: 2<<20});
	assert.ifError(x.error);assert.equal(x.signal,null);return x;
};
const ok=(bin,args,cwd,env)=>{
	const x=command(bin,args,cwd,env);assert.equal(x.status,0,x.stderr);return x.stdout;
};

/**
 * Use the published imported target as an ordinary downstream app would.
 *
 * @param profile - Public C, C++ or WIT native ABI.
 * @param mode - CMake config package or pkg-config imported target.
 */
export function installedCMakeProject(profile,mode)
{
	assert.ok(["c","cpp","wit-wasi"].includes(profile));
	assert.ok(mode==="pkg-config"||(mode==="config"&&profile!=="wit-wasi"));
	const {ext}=systemsHostNull[profile],pc=profile==="wit-wasi"?"host-null-demo-wit":"host-null-demo";
	return [
		"cmake_minimum_required(VERSION 3.22)"
		, "project(Downstream LANGUAGES "+(profile==="cpp"?"CXX":"C")+")"
		, ...(mode==="config"?["find_package(LeanBridgeHostNullDemo CONFIG REQUIRED)"]:["find_package(PkgConfig REQUIRED)","pkg_check_modules(Host REQUIRED IMPORTED_TARGET "+pc+")"])
		, "add_executable(consumer consumer."+ext+")"
		, "target_compile_options(consumer PRIVATE -UNDEBUG)"
		, "target_compile_features(consumer PRIVATE "+(profile==="cpp"?"cxx_std_20":"c_std_11")+")"
		, "target_link_libraries(consumer PRIVATE "+(mode==="config"?"LeanBridge::host_null_demo":"PkgConfig::Host")+")"
		, "install(TARGETS consumer RUNTIME DESTINATION bin)"
		, ""
	].join("\n");
}

/**
 * Compare every declared file with its digest, length and expected on-disk location.
 *
 * @param sdk - Absolute directory containing the installed SDK.
 * @param manifest - Expected files and hashes.
 */
const verifySDK=async(sdk,manifest)=>{
	for(const [name,entry] of Object.entries(manifest.files))
	{
		assert.ok(name.split("/").every(x=>x&&x!=="."&&x!==".."));const path=join(sdk,name);
		assert.equal(await realpath(path),path);const f=await lstat(path);
		assert.ok(f.isFile());assert.equal(f.size,entry.bytes);assert.equal(await deploymentFileHash(path),entry.sha256,name);
	}
};
/**
 * Run a public caller without loader overrides and verify the files actually selected by glibc.
 *
 * @param bin - Installed executable.
 * @param sdk - Expected origin of the selected package libraries.
 * @param libs - Pinned package library hashes.
 * @param profile - Public language/ABI under test.
 * @param cwd - Unrelated working directory.
 * @param root - Temporary probe root to normalize in the report.
 * @param recordProviders - Retain relative realpaths as well as digests when distinguishing identical package copies.
 */
const observe=async(bin,sdk,libs,profile,cwd,root,recordProviders=false)=>{
	const elf=ok("/usr/bin/readelf",["-dW",bin],cwd,offline);
	const search=[...elf.matchAll(/\((RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>({tag: m[1],paths: m[2].split(":").map(s=>s.replaceAll(root,"<trial>"))}));
	const executable=await deploymentFileHash(bin),x=command(bin,[],cwd,offline);
	if(x.status!==0)
	{
		assert.equal(x.status,127,x.stderr);assert.equal(x.stdout,"");
		const m=/error while loading shared libraries: ([^ :/]+): cannot open shared object file: No such file or directory/u.exec(x.stderr);
		assert.ok(m&&Object.hasOwn(libs,"lib/"+m[1]),x.stderr);return {executable,search,exit: 127,missing: m[1]};
	}
	assert.deepEqual([x.stdout,x.stderr],["host-null-"+profile+":"+systemsHostNull[profile].checks+"\n",""]);
	// Invoking ld-linux directly on an alias can give $ORIGIN the alias directory;
	// ordinary execve resolves the executable. Inspect that same ELF, not its launcher.
	const trace=ok("/lib64/ld-linux-x86-64.so.2",["--list",await realpath(bin)],cwd,offline),selected={},providers={};
	for(const line of trace.split("\n"))
	{
		const m=/^\s*(\S+) => (.+?) \(0x[a-f0-9]+\)$/u.exec(line);
		if(!m||!Object.hasOwn(libs,"lib/"+m[1]))continue;
		const key="lib/"+m[1];assert.ok(!Object.hasOwn(selected,key));
		const actual=await realpath(m[2]);assert.equal(actual,join(sdk,key));assert.equal(await deploymentFileHash(actual),libs[key]);selected[key]=libs[key];
		if(recordProviders)providers[key]=relative(root,actual);
	}
	assert.ok(selected[profile==="wit-wasi"?"lib/libhost_null_demo_wasmtime.so":"lib/libhost_null_demo.so"]);
	for(const lib of ["lib/libleanshared.so","lib/liblean_bridge_native.so"])assert.ok(selected[lib],lib);
	return {executable,search,exit: 0,checks: systemsHostNull[profile].checks,selected,...(recordProviders?{providers}:{})};
};

// Read-only helpers shared by the metadata experiment. The exact-handoff verifier
// always uses the unmodified manifest and has no experiment or override argument.
export {observe as inspectInstalledExecutable,verifySDK as verifyInstalledFiles};

/**
 * Examine one release using the same binary first installed and then moved; do not relink it.
 *
 * @param archive - Receipt-verified component tarball from the trusted handoff.
 * @param profile - C, C++ or WIT.
 * @param mode - Public discovery interface.
 * @param caller - Original positive/negative/boundary consumer source.
 */
export async function observeCMakeInstall(archive,profile,mode,caller)
{
	const project=installedCMakeProject(profile,mode),stem="host-null-demo-1.0.0-"+profile;
	const root=await mkdtemp(join(tmpdir(),"cmake-consumer-"));
	try
	{
		const src=join(root,"src"),build=join(root,"build"),sdk=join(root,"prefix"),moved=join(root,"moved prefix"),cwd=join(root,"unrelated");
		for(const d of [src,cwd])await mkdir(d);
		const tools={...offline,PATH: "/usr/bin:/bin",HOME: cwd,PKG_CONFIG_LIBDIR: join(sdk,"lib/pkgconfig")};
		// Only regular, uniquely named files in the authenticated package, with no path links.
		const names=new Set();
		const memberNames=ok("/usr/bin/tar",["--quoting-style=escape","-tzf",archive],cwd,tools).trimEnd().split("\n");
		const entries=ok("/usr/bin/tar",["--quoting-style=escape","-tvzf",archive],cwd,tools).trimEnd().split("\n");
		assert.equal(memberNames.length,entries.length);
		for(const [i,name] of memberNames.entries())
		{
			assert.ok(entries[i].startsWith("-")&&entries[i].endsWith(" "+name)&&name.startsWith(stem+"/"));
			assert.ok(name.split("/").every(n=>/^[A-Za-z0-9_+.-]+$/u.test(n)&&![".",".."].includes(n)));
			assert.ok(!names.has(name));names.add(name);
		}
		// tar invokes its gzip helper; allow only system tools while unpacking and building.
		ok("/usr/bin/tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",root],cwd,tools);
		await rename(join(root,stem),sdk);
		const manifest=JSON.parse(await readFile(join(sdk,"lean-bridge-package.json")));
		assert.deepEqual([...names].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].map(n=>stem+"/"+n).sort());
		await verifySDK(sdk,manifest);
		const libs=Object.fromEntries(Object.entries(manifest.files).filter(([k])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)).map(([k,v])=>[k,v.sha256]));
		await writeFile(join(src,"CMakeLists.txt"),project,{flag: "wx"});await writeFile(join(src,"consumer."+systemsHostNull[profile].ext),caller,{flag: "wx"});
		ok("/usr/bin/cmake",["-S",src,"-B",build,"-DCMAKE_PREFIX_PATH="+sdk,"-DCMAKE_INSTALL_PREFIX="+sdk,"-DCMAKE_FIND_USE_PACKAGE_REGISTRY=FALSE","-DCMAKE_FIND_USE_SYSTEM_PACKAGE_REGISTRY=FALSE"],cwd,tools);
		ok("/usr/bin/cmake",["--build",build,"--parallel","1"],cwd,tools);
		const built=await observe(join(build,"consumer"),sdk,libs,profile,cwd,root);assert.equal(built.exit,0);
		ok("/usr/bin/cmake",["--install",build],cwd,tools);
		await rm(src,{recursive: true});await rm(build,{recursive: true});
		const installed=await observe(join(sdk,"bin/consumer"),sdk,libs,profile,cwd,root);
		await rename(sdk,moved);await assert.rejects(lstat(sdk),{code: "ENOENT"});
		await verifySDK(moved,manifest);
		const relocated=await observe(join(moved,"bin/consumer"),moved,libs,profile,cwd,root);
		assert.equal(installed.executable,relocated.executable);assert.deepEqual(installed.search,relocated.search);
		return {project: sha256(project),caller: sha256(caller),built,installed,relocated};
	} finally
	{await rm(root,{recursive: true,force: true});}
}

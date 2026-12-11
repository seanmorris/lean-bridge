/** @file Exercise installed ownership callers before and after moving their SDK, without relinking. */
import assert from "node:assert/strict";
import {access,link,mkdir,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {basename,join,relative} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {copiedCleanEnvironment,runCopied} from "./copied-fixture-install.mjs";
import {pkgConfigArguments} from "./pkg-config-arguments.mjs";

const json=async f=>JSON.parse(await readFile(f,"utf8"));
const digest=async f=>sha256(await readFile(f));

/**
 * Record the files the dynamic loader actually chose. A byte-identical library at the old path is not a move.
 *
 * @param output - The loader's --list output for this executable.
 * @param sdk - Only permissible package prefix at this stage.
 * @param root - Consumer root; store relative evidence, not local temporary paths.
 * @param files - File inventory from the installed manifest.
 * @param required - Adapter, component and shared runtimes this caller must load.
 */
export async function ownedProviderPaths(output,sdk,root,files,required)
{
	const providers={};
	for(const [,name,path] of output.matchAll(/^\s*(\S+) => (.+?) \(0x[\da-f]+\)$/gmu))
	{
		const entry=files["lib/"+name];if(!entry)continue;
		assert.ok(!Object.hasOwn(providers,name));const real=await realpath(path);
		assert.equal(real,join(sdk,"lib",name),"Foreign provider for "+name);
		providers[name]={file: relative(root,real),sha256: entry.sha256};
	}
	for(const name of required)assert.ok(providers[name],"Missing provider "+name);
	return providers;
}

/**
 * Build the original caller with the installed package's public interfaces, then move its entire bin/lib tree.
 *
 * @param options - The original acceptance test's installation and public caller.
 * @param options.root - Private directory containing the installed package.
 * @param options.profile - Native C or C++.
 * @param options.pkg - Package-set entry.
 * @param options.source - Original consumer source.
 * @param options.success - Output prefix printed only after all assertions.
 * @param options.sanitize - Also compare the moved C++ caller with the cold sanitizer baseline.
 */
export async function relocateOwnedCaller({root,profile,pkg,source,success,sanitize=false})
{
	assert.ok(["c","cpp"].includes(profile));const cpp=profile==="cpp";
	const installed=join(root,pkg.name+"-"+pkg.version+"-"+profile),moved=join(root,"moved sdk");
	const bin=join(installed,"bin"),share=join(installed,"share/lean-bridge");
	const manifest=await json(join(installed,"lean-bridge-package.json"));
	const adapter=(await json(join(share,"native-c-adapter.json"))).library;
	const component=(await json(join(share,"component/native-component.json"))).library;
	const wanted=[adapter,component,"liblean_bridge_native.so","libleanshared.so"];
	for(const name of wanted)assert.ok(manifest.files["lib/"+name],name);
	const app=join(root,"ownership-client"),build=join(app,"build");
	await mkdir(app);await mkdir(bin,{recursive: true});
	const filename="consumer."+profile;await writeFile(join(app,filename),source,{flag: "wx"});
	const compiler=cpp?"/usr/bin/c++":"/usr/bin/cc",standard=cpp?"c++20":"c11";
	const env={...copiedCleanEnvironment,PATH: join(root,"tools"),PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig"),PKG_CONFIG_PATH: ""};
	const flags=await pkgConfigArguments(runCopied,manifest.pkgConfig,app,env);
	const compile=(name,extra)=>runCopied(compiler,["-std="+standard,"-Wall","-Wextra","-Werror","-UNDEBUG",...extra,filename,...flags,"-o",join(bin,name)],app,env);
	await compile("ownership-pkg",[]);
	if(sanitize)await compile("ownership-asan",["-O1","-g","-fsanitize=address,undefined","-fno-omit-frame-pointer","-no-pie"]);
	const lang=cpp?"CXX":"C";
	for(const s of [manifest.cmakePackage,manifest.cmakeTarget])assert.match(s,/^[A-Za-z0-9_:]+$/u);
	await writeFile(join(app,"CMakeLists.txt"),[
		"cmake_minimum_required(VERSION 3.20)"
		, "project(OwnershipClient LANGUAGES "+lang+")"
		, 'find_package('+manifest.cmakePackage+' '+pkg.version+' EXACT CONFIG REQUIRED PATHS "${CMAKE_PREFIX_PATH}" NO_DEFAULT_PATH)'
		, "add_executable(ownership-config "+filename+")"
		, "target_link_libraries(ownership-config PRIVATE "+manifest.cmakeTarget+")"
		, "target_compile_features(ownership-config PRIVATE "+(cpp?"cxx_std_20":"c_std_11")+")"
		, "target_compile_options(ownership-config PRIVATE -Wall -Wextra -Werror -UNDEBUG)"
		, "install(TARGETS ownership-config RUNTIME DESTINATION bin)"
	].join("\n")+"\n");
	const cmake=args=>runCopied("/usr/bin/cmake",args,app,{...env,PATH: "/usr/bin:/bin"});
	await cmake(["-S",app,"-B",build,"-DCMAKE_"+lang+"_COMPILER="+compiler,"-DCMAKE_PREFIX_PATH="+installed]);
	await cmake(["--build",build,"--parallel","1"]);await cmake(["--install",build,"--prefix",installed]);
	await rm(app,{recursive: true});
	const names=["ownership-pkg","ownership-config",...(sanitize?["ownership-asan"]:[])],binaries={},stages={};
	const providers=async (file,sdk)=>{
		const elf=(await runCopied("/usr/bin/readelf",["-dW",file],root)).stdout;
		assert.deepEqual([...elf.matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]),["$ORIGIN/../lib"]);
		const trace=(await runCopied("/lib64/ld-linux-x86-64.so.2",["--list",file],root)).stdout;
		return ownedProviderPaths(trace,sdk,root,manifest.files,wanted);
	};
	let stdout;
	const observe=async (sdk,stage)=>{
		const hosts={};stages[stage]=hosts;
		for(const name of names)
		{
			const exe=join(sdk,"bin",name),id=await digest(exe);
			hosts[name]=await providers(exe,sdk);
			if(stage==="installed")binaries[name]=id;
			else
			{
				assert.equal(id,binaries[name]);
				assert.deepEqual(Object.keys(hosts[name]).sort(),Object.keys(stages.installed[name]).sort());
			}
			if(name==="ownership-asan")continue;
			const r=await runCopied(exe,[],root);assert.equal(r.stderr,"");
			assert.match(r.stdout,new RegExp("^"+success+":[1-9][0-9]*\\n$","u"));
			if(stdout===undefined)stdout=r.stdout;else assert.equal(r.stdout,stdout);
		}
	};
	await observe(installed,"installed");await rename(installed,moved);await assert.rejects(access(installed),{code: "ENOENT"});await observe(moved,"moved");
	// Hardlinks provide a viable second copy at the old prefix without another copy of Lean on disk.
	// The loader's actual provider paths, not just identical bytes or stdout, must still select the move.
	await mkdir(join(installed,"lib"),{recursive: true});
	for(const key of Object.keys(manifest.files).filter(k=>/^lib\/[^/]+\.so(?:\.[0-9.]+)?$/u.test(k)))
	{
		const from=join(moved,key);assert.equal(await digest(from),manifest.files[key].sha256);
		await link(from,join(installed,"lib",basename(key)));
	}
	await observe(moved,"reoccupied");assert.deepEqual(stages.moved,stages.reoccupied);
	let sanitizer=null;
	if(sanitize)
	{
		const exe=join(moved,"bin/ownership-asan"),runtime={...copiedCleanEnvironment,ASAN_OPTIONS: "detect_leaks=1:halt_on_error=1",UBSAN_OPTIONS: "halt_on_error=1:print_stacktrace=1",LSAN_OPTIONS: "exitcode=0"};
		const cold=await runCopied(exe,[],root,{...runtime,LEAN_BRIDGE_OWNED_COLD_ONLY: "1"}),exercised=await runCopied(exe,[],root,runtime);
		assert.equal(cold.stdout,"cold\n");assert.equal(exercised.stdout,stdout);assert.doesNotMatch(exercised.stderr,/ERROR: AddressSanitizer|runtime error:/u);
		const normalize=s=>s.replace(/==\d+==/gu,"==PID==").replace(/0x[0-9a-f]+/gu,"ADDRESS").replaceAll(root,"<consumer>");
		assert.equal(normalize(exercised.stderr),normalize(cold.stderr));sanitizer={coldStdout: cold.stdout,stdout,startupStderr: normalize(cold.stderr)};
	}
	return {manifest,stdout,sanitizer,sourceSha256: sha256(source),deployment: {binaries,stages}};
}

/** @file Build downstream callers with exactly the options exported by the installed SDK. */
import assert from "node:assert/strict";
import {mkdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {copiedCleanEnvironment,runCopied} from "./copied-fixture-install.mjs";
import {pkgConfigArguments} from "./pkg-config-arguments.mjs";

/**
 * Compile both callers once; CMake installs its executable and removes build-tree search paths.
 *
 * @param root - Private downstream project with assembler/linker tools.
 * @param installed - Extracted release prefix.
 * @param config - SDK metadata and the consumer's source, language and test name.
 * @param config.manifest - Installed SDK metadata with pkg-config and CMake coordinates.
 * @param config.pkg - Package-set entry containing the exact version.
 * @param config.source - Unaltered downstream application's source code.
 * @param config.units - Named translation units when the unchanged consumer uses a separate observer.
 * @param config.defines - Compile-time switches selecting the same caller's public API.
 * @param config.loader - Link the system dynamic-loader API for an observational probe.
 * @param config.profile - C or C++.
 * @param config.prefix - Unique test executable stem.
 * @param config.sanitize - Additionally produce the ownership sanitizer executable.
 */
export async function compileStockCallers(root,installed,{manifest,pkg,source,units,defines=[],loader=false,profile,prefix,sanitize=false})
{
	assert.ok(["c","cpp"].includes(profile));assert.ok(["ownership","variant","tariff","proof"].includes(prefix));
	const cpp=profile==="cpp",app=join(root,prefix+"-client"),build=join(app,"build"),bin=join(installed,"bin");
	assert.notEqual(source===undefined,units===undefined,"Supply either the original source or named translation units");
	const sources=units??{["consumer."+profile]: source},names=Object.keys(sources);assert.ok(names.length);
	for(const name of names)assert.ok(/^[a-z][a-z0-9_-]*\.(?:c|cpp)$/u.test(name)&&name.endsWith("."+profile),name);
	for(const value of defines)assert.match(value,/^[A-Z][A-Z_0-9]*$/u);
	await mkdir(app);await mkdir(bin,{recursive: true});
	for(const [name,bytes] of Object.entries(sources))await writeFile(join(app,name),bytes,{flag: "wx"});
	const compiler=cpp?"/usr/bin/c++":"/usr/bin/cc",standard=cpp?"c++20":"c11";
	const env={...copiedCleanEnvironment,PATH: join(root,"tools"),PKG_CONFIG_LIBDIR: join(installed,"lib/pkgconfig"),PKG_CONFIG_PATH: ""};
	const flags=await pkgConfigArguments(runCopied,manifest.pkgConfig,app,env);
	const compile=(name,extra)=>runCopied(compiler,["-std="+standard,"-Wall","-Wextra","-Werror","-UNDEBUG",...defines.map(v=>"-D"+v),...extra,...names,...flags,...loader?["-ldl"]:[],"-o",join(bin,prefix+name)],app,env);
	await compile("-pkg",[]);
	if(sanitize)await compile("-asan",["-O1","-g","-fsanitize=address,undefined","-fno-omit-frame-pointer","-no-pie"]);
	const lang=cpp?"CXX":"C",target=prefix+"-config";
	for(const s of [manifest.cmakePackage,manifest.cmakeTarget])assert.match(s,/^[A-Za-z0-9_:]+$/u);
	const project=[
		"cmake_minimum_required(VERSION 3.20)"
		, "project(Consumer LANGUAGES "+lang+")"
		, 'find_package('+manifest.cmakePackage+' '+pkg.version+' EXACT CONFIG REQUIRED PATHS "${CMAKE_PREFIX_PATH}" NO_DEFAULT_PATH)'
		, "add_executable("+target+" "+names.join(" ")+")"
		, "target_link_libraries("+target+" PRIVATE "+manifest.cmakeTarget+(loader?" ${CMAKE_DL_LIBS}":"")+")"
		, ...defines.length?["target_compile_definitions("+target+" PRIVATE "+defines.join(" ")+")"]:[]
		, "target_compile_features("+target+" PRIVATE "+(cpp?"cxx_std_20":"c_std_11")+")"
		, "target_compile_options("+target+" PRIVATE -Wall -Wextra -Werror -UNDEBUG)"
		, "install(TARGETS "+target+" RUNTIME DESTINATION bin)"
	].join("\n")+"\n";await writeFile(join(app,"CMakeLists.txt"),project);
	const cmake=args=>runCopied("/usr/bin/cmake",args,app,{...env,PATH: "/usr/bin:/bin"});
	await cmake(["-S",app,"-B",build,"-DCMAKE_"+lang+"_COMPILER="+compiler,"-DCMAKE_PREFIX_PATH="+installed]);
	await cmake(["--build",build,"--parallel","1"]);await cmake(["--install",build,"--prefix",installed]);
	await rm(app,{recursive: true});return project;
}

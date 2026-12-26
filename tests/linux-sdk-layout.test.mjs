/** @file Exercise the stock Linux consumer layout with the real GNU driver and CMake install step. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { link, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { sdkCmakeLinkProperty, sdkLayoutContents, sdkLayoutFile, sdkPkgConfigOption } from "../src/release/linux-sdk-layout.mjs";
import { sha256 } from "../src/capsule/node.mjs";
import { nativeLayoutRecords, sdkFixtureOption, withFixtureRpath } from "./helpers/sdk-fixture-layout.mjs";
import { pkgConfigArguments } from "./helpers/pkg-config-arguments.mjs";
import { assertSdkLibraries, prepareSdkBin, prepareSharedSdkBin } from "./helpers/sdk-consumer-bin.mjs";
import { ownedProviderPaths } from "./helpers/owned-native-relocation.mjs";
import { moveCopiedClient, runCopiedNativeClient } from "./helpers/copied-native-loader.mjs";
import { variantRun } from "./helpers/variant-sdk-relocation.mjs";

test("copied native replays use the real bin/lib layout without a fixture-supplied loader path", {skip: process.platform!=="linux"||process.arch!=="x64"},async t=>{
	const root=await mkdtemp(join(tmpdir(),"copied SDK "));t.after(()=>rm(root,{recursive: true}));
	const app=join(root,"original app"),moved=join(root,"moved app"),sdk=join(app,"package"),lib=join(sdk,"lib"),share=join(sdk,"share/lean-bridge");
	for(const dir of [lib,join(share,"component"),join(app,"bin")])await mkdir(dir,{recursive: true});
	await symlink("package/lib",join(app,"lib"));await symlink("bin/consumer",join(app,"consumer"));
	const compile=args=>execFileSync("/usr/bin/cc",args,{cwd: root,env: {PATH: "/usr/bin:/bin"},timeout: 30000});
	const names=["libcomponent_fixture.so","libadapter.so","libleanshared.so","liblean_bridge_native.so","libfixture_wasmtime.so","libwasmtime.so"],files={};
	for(const [i,name] of names.entries())
	{
		await writeFile(join(root,"unit.c"),"int value"+i+"(void){return "+i+";}\n");
		compile(["-shared","-fPIC","unit.c","-Wl,-soname,"+name,"-o",join(lib,name)]);
		const bytes=await readFile(join(lib,name));files["lib/"+name]={bytes: bytes.length,sha256: sha256(bytes)};
	}
	await writeFile(join(sdk,"lean-bridge-package.json"),JSON.stringify({ecosystem: "cpp",kind: "lean-bridge-native-c-package",files}));
	await writeFile(join(share,"component/native-component.json"),JSON.stringify({library: names[0]}));
	await writeFile(join(share,"native-c-adapter.json"),JSON.stringify({library: names[1]}));
	await writeFile(join(root,"main.c"),"extern int value1(void);int main(void){return value1()!=1;}\n");
	compile(["main.c","-Wl,--no-as-needed","-L",lib,...names.map(n=>"-l:"+n),"-Wl,-rpath,$ORIGIN/../lib","-o",join(app,"bin/consumer")]);
	assert.equal((await runCopiedNativeClient(app,sdk)).stderr,"");
	await writeFile(join(sdk,"lean-bridge-package.json"),JSON.stringify({ecosystem: "wit-wasi",kind: "lean-bridge-ordinary-wit-package",files}));
	await writeFile(join(sdk,"native-wit-adapter.json"),JSON.stringify({library: "missing.so"}));
	await assert.rejects(runCopiedNativeClient(app,sdk),/Missing provider missing.so/u);
	await writeFile(join(sdk,"native-wit-adapter.json"),JSON.stringify({library: names[4]}));
	const stages=await moveCopiedClient(app,moved,"package","");
	assert.deepEqual(stages.moved,stages.reoccupied);
	assert.equal(stages.installed.providers[names[5]].file,"original app/package/lib/libwasmtime.so");
	assert.equal(stages.moved.providers[names[5]].file,"moved app/package/lib/libwasmtime.so");
	compile(["main.c","-L",join(app,"package/lib"),"-l:libadapter.so","-Wl,-rpath,"+join(app,"package/lib"),"-o",join(moved,"bin/consumer")]);
	await assert.rejects(runCopiedNativeClient(moved,join(moved,"package")),/ORIGIN/u);
});

test("variant output must name each mapped SDK library exactly once at the correct prefix",async t=>{
	const root=await mkdtemp(join(tmpdir(),"variant-mappings-"));t.after(()=>rm(root,{recursive: true}));
	const sdk=join(root,"moved sdk"),old=join(root,"old sdk"),names=["liba.so","libb.so"],files={};
	for(const dir of [sdk,old])await mkdir(join(dir,"lib"),{recursive: true});
	for(const name of names)
	{
		const file=join(sdk,"lib",name);await writeFile(file,name);await link(file,join(old,"lib",name));
		files["lib/"+name]={bytes: name.length,sha256: sha256(name)};
	}
	const report=(prefix,libraries=names,line="c-variant-ok:1815:518:1")=>line+"\n"+libraries.map(n=>"library:"+join(prefix,"lib",n)+"\n").join("");
	const read=raw=>variantRun(raw,sdk,files,"c",names);
	assert.equal((await read(report(sdk))).calls,518);
	await assert.rejects(read(report(old)),/Foreign mapped variant library/u);
	await assert.rejects(read(report(sdk,["liba.so","liba.so"])));
	await assert.rejects(read(report(sdk,names,"c-variant-ok:1815:518:0")));
});

test("owned callers must load the moved library, even when the old path names the same inode",async t=>{
	const root=await mkdtemp(join(tmpdir(),"owned-sdk-provider-"));t.after(()=>rm(root,{recursive: true}));
	const name="libexample.so",old=join(root,"installed sdk"),moved=join(root,"moved sdk"),lib=sdk=>join(sdk,"lib",name);
	for(const sdk of [old,moved])await mkdir(join(sdk,"lib"),{recursive: true});
	await writeFile(lib(moved),"identical bytes");await link(lib(moved),lib(old));
	const id=sha256("identical bytes"),files={["lib/"+name]: {sha256: id}},trace=sdk=>"  "+name+" => "+lib(sdk)+" (0xabcdef)\n";
	assert.deepEqual(await ownedProviderPaths(trace(moved),moved,root,files,[name]),{[name]: {file: "moved sdk/lib/"+name,sha256: id}});
	await assert.rejects(ownedProviderPaths(trace(old),moved,root,files,[name]),/Foreign provider/u);
	await assert.rejects(ownedProviderPaths("",moved,root,files,[name]),/Missing provider/u);
});

test("native reports require the producer's layout file and both discovery references", () => {
	const current = Buffer.from('import { sdkLayoutFile } from "./linux-sdk-layout.mjs";');
	const legacy = Buffer.from("Libs: -L${libdir} -Wl,-rpath,${libdir}");
	const receipt = { pkgConfig: "sample", cmakePackage: "Sample", files: {} };
	const files = new Map();
	const verify = producer => nativeLayoutRecords(producer, files, receipt);
	assert.deepEqual(verify(legacy), {});
	assert.throws(() => verify(current), /lean-bridge-bin-layout/u);

	const pc = "lib/pkgconfig/sample.pc", cmake = "lib/cmake/Sample/SampleConfig.cmake";
	files.set(pc, Buffer.from("Libs: -L${libdir} " + sdkPkgConfigOption + " -lsample"));
	files.set(cmake, Buffer.from(sdkCmakeLinkProperty("${_LB_PREFIX}")));
	files.set(sdkLayoutFile, Buffer.from(sdkLayoutContents));
	receipt.files[sdkLayoutFile] = { bytes: Buffer.byteLength(sdkLayoutContents), sha256: sha256(sdkLayoutContents) };
	assert.deepEqual(verify(current), receipt.files);
	assert.throws(() => verify(legacy), /lean-bridge-bin-layout/u);
	for(const [path, token] of [[pc, "-L${libdir}"], [pc, sdkPkgConfigOption], [cmake, sdkLayoutFile], [sdkLayoutFile, "$ORIGIN"]])
	{
		const bytes = files.get(path);
		files.set(path, Buffer.from(bytes.toString().replace(token, "wrong")));
		assert.throws(() => verify(current), assert.AssertionError, path);
		files.set(path, bytes);
	}
});

test("custom fixture layouts distinguish current and historical SDK flags", () => {
	const lib = "/sdk/lib", abs = "-Wl,-rpath,/sdk/lib", rsp = "@/sdk/lib/lean-bridge-bin-layout.rsp";
	assert.equal(sdkFixtureOption({}, lib), abs);
	assert.equal(sdkFixtureOption({[sdkLayoutFile]: {bytes: Buffer.byteLength(sdkLayoutContents), sha256: sha256(sdkLayoutContents)}}, lib), rsp);
	assert.throws(() => sdkFixtureOption({[sdkLayoutFile]: {bytes: 0, sha256: sha256("")}}, lib));
	for(const flag of [abs, rsp]) assert.deepEqual(withFixtureRpath(["-L/sdk/lib", flag, "-ldemo"], "/sdk", "$ORIGIN/custom"),
		["-L/sdk/lib", "-Wl,-rpath,$ORIGIN/custom", "-ldemo"]);
	for(const flags of [[], [rsp, abs], ["@/other/lib/lean-bridge-bin-layout.rsp"]])
		assert.throws(() => withFixtureRpath(flags, "/sdk", "$ORIGIN/custom"));
});

test("installed applications prefer the moved SDK even when another release occupies the old prefix", {skip: process.platform !== "linux"}, async t => {
	const root = await mkdtemp(join(tmpdir(), "sdk-layout-"));
	t.after(() => rm(root, {recursive: true, force: true}));
	const sdk = join(root, "original sdk"), moved = join(root, "moved sdk"), src = join(root, "src"), build = join(root, "build");
	for(const dir of [src, join(sdk, "bin"), join(sdk, "lib/pkgconfig"), join(sdk, "lib/cmake/Demo")]) await mkdir(dir, {recursive: true});
	const env = {PATH: "/usr/bin:/bin", LC_ALL: "C", PKG_CONFIG_LIBDIR: join(sdk, "lib/pkgconfig")};
	const run = (tool, args) => execFileSync(tool, args, {cwd: root, env, encoding: "utf8", timeout: 30000});
	const lib = async value => {
		await writeFile(join(root, "value.c"), "int value(void) { return " + value + "; }");
		run("cc", ["-shared", "-fPIC", "value.c", "-Wl,-soname,libdemo.so", "-o", join(sdk, "lib/libdemo.so")]);
	};
	await lib(42);
	await writeFile(join(sdk, sdkLayoutFile), sdkLayoutContents);
	await writeFile(join(sdk, "lib/pkgconfig/demo.pc"), [
		"libdir=${pcfiledir}/.."
		, "Name: demo"
		, "Description: SDK layout fixture"
		, "Version: 1.0"
		, "Libs: -L${libdir} " + sdkPkgConfigOption + " -ldemo", ""
	].join("\n"));
	await writeFile(join(sdk, "lib/cmake/Demo/DemoConfig.cmake"), [
		'get_filename_component(prefix "${CMAKE_CURRENT_LIST_DIR}/../../.." ABSOLUTE)'
		, "add_library(Demo::Demo SHARED IMPORTED)"
		, 'set_target_properties(Demo::Demo PROPERTIES IMPORTED_LOCATION "${prefix}/lib/libdemo.so" ' + sdkCmakeLinkProperty("${prefix}") + ")"
	].join("\n"));
	await writeFile(join(src, "client.c"), '#include <stdio.h>\nint value(void);\nint main(void) { printf("%d\\n", value()); return 0; }\n');
	await writeFile(join(src, "CMakeLists.txt"), [
		"cmake_minimum_required(VERSION 3.20)"
		, "project(sdk C)"
		, "find_package(Demo REQUIRED CONFIG)"
		, "find_package(PkgConfig REQUIRED)"
		, "pkg_check_modules(DemoPC REQUIRED IMPORTED_TARGET demo)"
		, "add_executable(config client.c)"
		, "target_link_libraries(config PRIVATE Demo::Demo)"
		, "add_executable(pc client.c)"
		, "target_link_libraries(pc PRIVATE PkgConfig::DemoPC)"
		, "install(TARGETS config pc RUNTIME DESTINATION bin)"
	].join("\n"));
	const argv = await pkgConfigArguments((tool,args,cwd,env)=>({stdout: execFileSync(tool,args,{cwd,env,encoding: "utf8"})}), "demo", root, env);
	assert.ok(argv.some(arg=>arg.startsWith("@") && arg.includes("original sdk/")), "response-file path must remain one argument");
	run("cc", [join(src, "client.c"), ...argv, "-o", join(sdk, "bin/direct")]);
	run("cmake", ["-S", src, "-B", build, "-DCMAKE_PREFIX_PATH=" + sdk]);
	run("cmake", ["--build", build, "--parallel", "1"]);
	run("cmake", ["--install", build, "--prefix", sdk]);
	for(const entry of ["direct","config","pc"]) assert.equal(run(join(sdk, "bin", entry), []), "42\n");
	await rename(sdk, moved);
	// Recompile the documented client after relocation. The compiler can
	// find the SDK even when the eventual loader cannot.
	env.PKG_CONFIG_LIBDIR = join(moved, "lib/pkgconfig");
	const flags = await pkgConfigArguments((tool,args,cwd,env)=>({stdout: execFileSync(tool,args,{cwd,env,encoding: "utf8"})}), "demo", root, env);
	const app = join(root, "application");
	const bin = await prepareSdkBin(app, moved);
	const flat = join(app, "documented"), client = join(bin, "documented");
	run("cc", [join(src, "client.c"), ...flags, "-o", flat]);
	assert.throws(() => execFileSync(flat, [], {cwd: root, env, stdio: "pipe"}),
		error => error.status === 127 && error.stderr.toString().includes("libdemo.so"));
	await rename(flat, client);
	await rm(build, {recursive: true}); await rm(src, {recursive: true});
	await mkdir(join(sdk, "lib"), {recursive: true}); await lib(17);
	assert.equal(run(client, []), "42\n");
	const loaded = run("ldd", [client]);
	await assertSdkLibraries(loaded, moved, ["libdemo.so"]);
	await assert.rejects(assertSdkLibraries(loaded, sdk, ["libdemo.so"]), /libdemo\.so/u);
	await assert.rejects(assertSdkLibraries(loaded, moved, ["libmissing.so"]), /libmissing\.so/u);
	await assert.rejects(assertSdkLibraries(loaded + loaded, moved, ["libdemo.so"]), /libdemo\.so/u);
	for(const entry of ["direct","config","pc"])
{
		const bin = join(moved, "bin", entry);
		assert.equal(run(bin, []), "42\n");
		const paths = [...run("readelf", ["-d", bin]).matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(match => match[1]);
		assert.deepEqual(paths, ["$ORIGIN/../lib"]);
}
});

test("shared deployments use only declared SDK libraries and reject conflicting providers", {skip: process.platform !== "linux"}, async t => {
	const root = await mkdtemp(join(tmpdir(), "sdk-pair-"));
	t.after(() => rm(root, {recursive: true, force: true}));
	const run = (tool, args) => execFileSync(tool, args, {cwd: root, env: {PATH: "/usr/bin:/bin", LC_ALL: "C"}, encoding: "utf8"});
	const prefixes = [join(root, "one"), join(root, "two")];
	for(const [index, prefix] of prefixes.entries())
	{
		await mkdir(join(prefix, "lib"), {recursive: true});
		const files = {};
		for(const name of ["common", index ? "right" : "left", "unused"])
		{
			const file = "lib/lib" + name + ".so" + (name === "common" ? ".1" : "");
			await writeFile(join(root, "value.c"), "int " + name + "(void) { return 14; }");
			run("cc", ["-shared", "-fPIC", "value.c", "-Wl,-soname," + file.slice(4), "-o", join(prefix, file)]);
			if(name !== "unused") files[file] = {sha256: sha256(await readFile(join(prefix, file)))};
		}
		await writeFile(join(prefix, "lean-bridge-package.json"), JSON.stringify({files}));
	}
	const deployment = join(root, "deployment");
	const bin = await prepareSharedSdkBin(deployment, prefixes);
	await assert.rejects(readFile(join(deployment, "lib/libunused.so")), {code: "ENOENT"});
	await writeFile(join(root, "app.c"), "int left(void), right(void), common(void); int main(void) { return left()+right()+common()!=42; }");
	await writeFile(join(prefixes[0], sdkLayoutFile), sdkLayoutContents);
	const app = join(bin, "app");
	run("cc", ["app.c", ...prefixes.map(prefix => "-L" + join(prefix, "lib")), "@" + join(prefixes[0], sdkLayoutFile), "-lleft", "-lright", "-l:libcommon.so.1", "-o", app]);
	run(app, []);
	const loaded = run("ldd", [app]);
	await assertSdkLibraries(loaded, prefixes[0], ["libleft.so", "libcommon.so.1"]);
	await assertSdkLibraries(loaded, prefixes[1], ["libright.so"]);
	const path = join(prefixes[1], "lean-bridge-package.json");
	const manifest = JSON.parse(await readFile(path));
	manifest.files["lib/libcommon.so.1"].sha256 = "0".repeat(64);
	await writeFile(path, JSON.stringify(manifest));
	await assert.rejects(prepareSharedSdkBin(join(root, "conflict"), prefixes), /conflicting SDK libraries/u);
});

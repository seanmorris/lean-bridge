/** @file Try packaging alternatives on a private extracted SDK; never write to a producer handoff. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {link,lstat,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {inspectInstalledExecutable,installedCMakeProject,verifyInstalledFiles} from "./candidate-systems-cmake-install.mjs";
import {systemsHostNull} from "./candidate-systems-null-packages.mjs";

const origin="-Wl,-rpath,$ORIGIN/../lib";
const response="lean-bridge-bin-layout.rsp";
const recipes=["original","inline","response-file","stale-first"];
const run=(bin,args,cwd,env)=>execFileSync("/usr/bin/"+bin,args,{cwd,env,encoding: "utf8",timeout: 90000,maxBuffer: 1<<20});

/**
 * Change only public discovery metadata in the private experiment.
 *
 * @param sdk - Extracted copy.
 * @param profile - Installed public API.
 * @param recipe - Link metadata under test.
 * @param manifest - Original package member hashes.
 */
async function metadata(sdk,profile,recipe,manifest)
{
	const changed={};
	if(recipe==="original")return changed;
	// These are derivative *metadata bytes*. Never reseal the official manifest or receipt.
	const replace=async(path,before,after)=>{
		const loc=join(sdk,path),text=await readFile(loc,"utf8");
		assert.equal(sha256(text),manifest.files[path].sha256);assert.equal(text.split(before).length,2);
		const updated=text.replace(before,()=>after);await writeFile(loc,updated);
		changed[path]={bytes: Buffer.byteLength(updated),sha256: sha256(updated)};
	};
	const pc=profile==="wit-wasi"?"host-null-demo-wit":"host-null-demo";
	const old="-Wl,-rpath,${libdir}",opt=recipe==="inline"?origin:"@${libdir}/"+response;
	const pcFile="lib/pkgconfig/"+pc+".pc";
	if(recipe==="stale-first")await replace(pcFile,"\nCflags:"," "+opt+"\nCflags:");
	else await replace(pcFile,old,opt);
	if(profile!=="wit-wasi")
	{
		const config="lib/cmake/LeanBridgeHostNullDemo/LeanBridgeHostNullDemoConfig.cmake";
		const option=recipe==="inline"?origin:"@${_LB_PREFIX}/lib/"+response;
		const options=(recipe==="stale-first"?"-Wl,-rpath,${_LB_PREFIX}/lib;":"")+option;
		await replace(config,"    IMPORTED_LOCATION ",'    INTERFACE_LINK_OPTIONS "'+options+'"\n    IMPORTED_LOCATION ');
	}
	if(recipe!=="inline")
	{
		const path="lib/"+response,body=origin+"\n";assert.ok(!Object.hasOwn(manifest.files,path));
		await writeFile(join(sdk,path),body,{flag: "wx"});changed[path]={bytes: Buffer.byteLength(body),sha256: sha256(body)};
	}
	return changed;
}

/**
 * Link with ordinary CMake config, FindPkgConfig and direct pkg-config tooling; install and move without relinking.
 *
 * @param archive - Authenticated HostNull package tarball, not a file to be modified.
 * @param profile - Public API under test.
 * @param recipe - Original metadata, inline literal, or driver response file.
 * @param ref - Pinned installed caller identity and library selection from the original control.
 */
export async function layoutTrial(archive,profile,recipe,ref)
{
	assert.ok(recipes.includes(recipe));assert.ok(["c","cpp","wit-wasi"].includes(profile));
	const root=await mkdtemp(join(tmpdir(),"sdk-layout-")),sdk=join(root,"initial sdk"),moved=join(root,"moved sdk");
	const src=join(root,"src"),build=join(root,"build"),cwd=join(root,"unrelated"),bin="bin",rows={};
	const env={LANG: "C",LC_ALL: "C",PATH: "/usr/bin:/bin",HOME: cwd,PKG_CONFIG_LIBDIR: join(sdk,"lib/pkgconfig")};
	const stem="host-null-demo-1.0.0-"+profile,ext=systemsHostNull[profile].ext;
	try
	{
		await mkdir(cwd);await mkdir(src);await mkdir(build);
		run("tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",root],cwd,env);await rename(join(root,stem),sdk);
		const raw=await readFile(join(sdk,"lean-bridge-package.json")),manifest=JSON.parse(raw);
		await verifyInstalledFiles(sdk,manifest);
		const edits=await metadata(sdk,profile,recipe,manifest),expected={files: {...manifest.files,...edits}};
		await verifyInstalledFiles(sdk,expected);await mkdir(join(sdk,bin),{recursive: true});
		const caller=await readFile(new URL("../../tests/fixtures/host-null-consumers/"+profile+"."+ext,import.meta.url));
		assert.equal(sha256(caller),ref.caller);
		const modes=profile==="wit-wasi"?["direct","pkg-config"]:["direct","config","pkg-config"];
		for(const mode of modes)
		{
			const s=join(src,mode),b=join(build,mode);await mkdir(s);
			const file=join(s,"consumer."+ext);await writeFile(file,caller,{flag: "wx"});
			const installed=join(sdk,bin,mode);
			if(mode==="direct")
			{
				const pc=profile==="wit-wasi"?"host-null-demo-wit":"host-null-demo";
				const flags=run("pkg-config",["--cflags","--libs",pc],cwd,env);
				// Decode pkg-config's shell quoting without evaluating it or changing any option.
				const argv=JSON.parse(run("python3",["-c","import json,shlex,sys; print(json.dumps(shlex.split(sys.argv[1])))",flags],cwd,env));
				run(profile==="cpp"?"c++":"cc",[profile==="cpp"?"-std=c++20":"-std=c11","-UNDEBUG",file,...argv,"-o",installed],cwd,env);
			}
			else
			{
				await writeFile(join(s,"CMakeLists.txt"),installedCMakeProject(profile,mode),{flag: "wx"});
				run("cmake",["-S",s,"-B",b,"-DCMAKE_PREFIX_PATH="+sdk,"-DCMAKE_INSTALL_PREFIX="+sdk,"-DCMAKE_FIND_USE_PACKAGE_REGISTRY=FALSE","-DCMAKE_FIND_USE_SYSTEM_PACKAGE_REGISTRY=FALSE"],cwd,env);
				run("cmake",["--build",b,"--parallel","1"],cwd,env);run("cmake",["--install",b],cwd,env);
				await rename(join(sdk,bin,"consumer"),installed);
			}
		}
		await rm(src,{recursive: true});await rm(build,{recursive: true});
		for(const [pass,where] of [["installed",sdk],["relocated",moved]])
		{
			if(pass==="relocated")
			{
				await rename(sdk,moved);await assert.rejects(lstat(sdk),{code: "ENOENT"});
				assert.deepEqual(await readFile(join(moved,"lean-bridge-package.json")),raw);await verifyInstalledFiles(moved,expected);
			}
			for(const mode of modes)
			{
				const stage=await inspectInstalledExecutable(join(where,bin,mode),where,ref.built.selected,profile,cwd,root);
				if(stage.exit===0)assert.deepEqual(stage.selected,ref.built.selected);
				(rows[mode]??={})[pass]=stage;
			}
		}
		for(const r of Object.values(rows))
		{
			assert.equal(r.installed.executable,r.relocated.executable);assert.deepEqual(r.installed.search,r.relocated.search);
			r.sameBinary=true;
		}
		if(recipe==="response-file"||recipe==="stale-first")
		{
			// Reuse the exact original library bytes at their former path. Equal hashes alone
			// cannot distinguish the two prefixes; inspectInstalledExecutable checks realpaths.
			await mkdir(join(sdk,"lib/pkgconfig"),{recursive: true});
			for(const file of Object.keys(ref.built.selected))await link(join(moved,file),join(sdk,file));
			const previous=recipe==="stale-first";
			for(const mode of modes)
			{
				const obs=await inspectInstalledExecutable(join(moved,bin,mode),previous?sdk:moved,ref.built.selected,profile,cwd,root);
				assert.equal(obs.exit,0);assert.equal(obs.executable,rows[mode].installed.executable);assert.deepEqual(obs.selected,ref.built.selected);
				rows[mode].reoccupied=previous?"previous-prefix":"moved-sdk";
			}
		}
		return {caller: ref.caller,archive: ref.archive,edits,rows};
	}
	finally
	{await rm(root,{recursive: true,force: true});}
}

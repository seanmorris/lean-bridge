/** @file Install public Dials C/C++ clients, remove the build tree, and move the unchanged applications. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {access,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkDialsProtocols,dialsSites} from "./candidate-dials.mjs";
import {deploymentFileHash,verifyInstalledFiles} from "./candidate-systems-cmake-install.mjs";

const offline={LC_ALL: "C",PATH: "/no-author-tools",LEAN_NUM_THREADS: "1"};
const exec=(bin,args,cwd,env=offline)=>{
	const r=spawnSync(bin,args,{cwd,env,encoding: "utf8",timeout: 90000});assert.ifError(r.error);assert.equal(r.signal,null);return r;
};
const ok=r=>{assert.equal(r.status,0,r.stderr);return r.stdout;};
const missing=path=>assert.rejects(access(path),{code: "ENOENT"});
const targetName="LeanBridge::lbc_dials";

/**
 * Check one actual executable, the finalizer side effect and the libraries selected by glibc.
 *
 * @param bin - Unchanged application executable.
 * @param sdk - Expected installed library prefix.
 * @param root - Private run directory, normalized out of the evidence.
 * @param manifest - Exact installed file inventory.
 */
async function observe(bin,sdk,root,manifest)
{
	const cwd=join(root,"unrelated"),state=join(cwd,"state");await missing(state);
	const elf=ok(exec("/usr/bin/readelf",["--dynamic",bin],cwd));
	const search=[...elf.matchAll(/\((RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>({tag: m[1],paths: m[2].replaceAll(root,"<trial>").split(":")}));
	const run=exec(bin,[],cwd);
	if(run.status===127)
	{
		const match=/error while loading shared libraries: ([^ :/]+): cannot open shared object file: No such file or directory/u.exec(run.stderr);
		assert.ok(match&&Object.hasOwn(manifest.files,"lib/"+match[1]),run.stderr);assert.equal(run.stdout,"");await missing(state);
		return {exit: 127,missing: match[1],search};
	}
	assert.equal(ok(run),"");assert.equal(run.stderr,"");assert.equal(await readFile(state,"utf8"),"closed");await unlink(state);
	const selected={};
	for(const line of ok(exec("/lib64/ld-linux-x86-64.so.2",["--list",bin],cwd)).split("\n"))
	{
		const m=/^\s*(\S+) => (.+?) \(0x[a-f0-9]+\)$/u.exec(line);if(!m)continue;
		const key="lib/"+m[1];if(!Object.hasOwn(manifest.files,key))continue;
		assert.equal(await realpath(m[2]),join(sdk,key));const hash=await deploymentFileHash(m[2]);
		assert.equal(hash,manifest.files[key].sha256);selected[key]=hash;
	}
	for(const f of ["liblbc_dials.so","libleanshared.so"])assert.ok(selected["lib/"+f],f);
	return {exit: 0,finalizer: "closed",selected,search};
}

/**
 * Compile with unmodified pkg-config flags and install with the published CMake target.
 *
 * @param root - Private trial directory.
 * @param sdk - Installed package prefix.
 * @param target - Consumer language.
 * @param caller - Original application source.
 */
async function build(root,sdk,target,caller)
{
	const work=join(root,"source"),out=join(root,"build"),cpp=target==="cpp",env={PATH: "/usr/bin:/bin",LC_ALL: "C",PKG_CONFIG_LIBDIR: join(sdk,"lib/pkgconfig")};
	await mkdir(work);await mkdir(join(sdk,"bin"));const src="consumer."+target;await writeFile(join(work,src),caller);
	const flags=ok(exec("/usr/bin/pkg-config",["--cflags","--libs","dials"],work,env));
	const args=JSON.parse(ok(exec("/usr/bin/python3",["-c","import json,shlex,sys; print(json.dumps(shlex.split(sys.argv[1])))",flags],work,env)));
	ok(exec(cpp?"/usr/bin/c++":"/usr/bin/cc",[cpp?"-std=c++20":"-std=c11","-UNDEBUG","-Wall","-Wextra","-Werror",src,...args,"-pthread","-ldl","-o",join(sdk,"bin/pkg")],work,env));
	const project=[
		"cmake_minimum_required(VERSION 3.20)"
		, "project(Installed LANGUAGES "+(cpp?"CXX":"C")+")"
		, "find_package(LeanBridgeLbcDials CONFIG REQUIRED)"
		, "find_package(Threads REQUIRED)"
		, "add_executable(config "+src+")"
		, "target_compile_options(config PRIVATE -UNDEBUG)"
		, "target_compile_features(config PRIVATE "+(cpp?"cxx_std_20":"c_std_11")+")"
		, "target_link_libraries(config PRIVATE "+targetName+" Threads::Threads ${CMAKE_DL_LIBS})"
		, "install(TARGETS config RUNTIME DESTINATION bin)"
	];
	await writeFile(join(work,"CMakeLists.txt"),project.join("\n")+"\n");
	ok(exec("/usr/bin/cmake",["-S",work,"-B",out,"-DCMAKE_PREFIX_PATH="+sdk,"-DCMAKE_INSTALL_PREFIX="+sdk],work,env));
	ok(exec("/usr/bin/cmake",["--build",out,"--parallel","1"],work,env));
	ok(exec("/usr/bin/cmake",["--install",out],work,env));
	return {work,out};
}

/**
 * Run the original public application through two discovery interfaces at both physical locations.
 *
 * @param handoff - Independently built exact release.
 * @param ref - Pinned producer receipt, tree, binding and archive identities.
 * @param target - C11 or C++20 consumer.
 * @param caller - Frozen public application source.
 * @param occupy - Also restore the original SDK and reject a loader that selects it.
 */
export async function nativeDialsTrial(handoff,ref,target,caller,occupy=false)
{
	assert.ok(["c","cpp"].includes(target));const stem="dials-1.0.0-"+target,member="archives/"+stem+".tar.gz";
	const receiptPath=join(handoff,"package-set-receipt.json");assert.equal(await deploymentFileHash(receiptPath),ref.receipt);
	const {receipt}=await readVerifiedPackageSetReceipt({receiptPath}),[pkg]=receipt.packages,[artifact]=pkg.artifacts;
	assert.deepEqual([receipt.source.treeSha256,receipt.packages.length,pkg.name,pkg.profile,pkg.target,pkg.artifacts.length,artifact.path,artifact.sha256],
		[ref.tree,1,"dials","native-"+target+"-io-v1",target,1,member,ref.archive]);
	const archive=join(handoff,member),bytes=await readFile(archive);assert.equal(sha256(bytes),ref.archive);
	const members=readClosedPackageTarGz(bytes,{root: stem}),manifest=JSON.parse(members.get("lean-bridge-package.json"));
	assert.deepEqual([...members.keys()].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].sort());members.clear();
	assert.deepEqual([manifest.ecosystem,manifest.profile,manifest.name,manifest.pkgConfig,manifest.cmakeTarget,manifest.bindingIrSha256,manifest.runtimeIdentity],
		[target,pkg.profile,"dials","dials",targetName,ref.binding,pkg.runtimeIdentity]);
	const root=await mkdtemp(join(tmpdir(),"native-dials-")),sdk=join(root,"initial sdk"),moved=join(root,"moved sdk");
	try
	{
		await mkdir(join(root,"unrelated"));
		ok(exec("/usr/bin/tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",root],root,{PATH: "/usr/bin:/bin",LC_ALL: "C"}));
		await rename(join(root,stem),sdk);await verifyInstalledFiles(sdk,manifest);
		const ir=JSON.parse(await readFile(join(sdk,"share/lean-bridge/binding-ir.json")));
		assert.equal(hashBindingIr(ir),ref.binding);checkDialsProtocols(dialsSites(ir,target));
		const {work,out}=await build(root,sdk,target,caller);
		const buildTree=await observe(join(out,"config"),sdk,root,manifest);assert.equal(buildTree.exit,0);
		await rm(work,{recursive: true});await rm(out,{recursive: true});
		const bins=["pkg","config"],fingerprints={},installed={},relocated={};
		for(const name of bins)
		{
			const bin=join(sdk,"bin",name);fingerprints[name]=await deploymentFileHash(bin);
			installed[name]=await observe(bin,sdk,root,manifest);
		}
		await rename(sdk,moved);await missing(sdk);await verifyInstalledFiles(moved,manifest);
		for(const name of bins)
		{
			const bin=join(moved,"bin",name);assert.equal(await deploymentFileHash(bin),fingerprints[name]);
			relocated[name]=await observe(bin,moved,root,manifest);assert.deepEqual(relocated[name].search,installed[name].search);
		}
		const row={archive: artifact.sha256,receipt: ref.receipt,binding: hashBindingIr(ir),caller: sha256(caller),manifest: await deploymentFileHash(join(moved,"lean-bridge-package.json")),unchangedExecutables: true,buildTree,installed,relocated};
		if(occupy)
		{
			ok(exec("/usr/bin/tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",root],root,{PATH: "/usr/bin:/bin",LC_ALL: "C"}));
			await rename(join(root,stem),sdk);await verifyInstalledFiles(sdk,manifest);
			row.occupied={};
			for(const name of bins)
			{
				const bin=join(moved,"bin",name);assert.equal(await deploymentFileHash(bin),fingerprints[name]);
				row.occupied[name]=await observe(bin,moved,root,manifest);assert.equal(row.occupied[name].exit,0);
			}
			assert.deepEqual(row.occupied,relocated);
		}
		assert.equal(await deploymentFileHash(archive),ref.archive);return row;
	}
	finally
	{await rm(root,{recursive: true});}
}

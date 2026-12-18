/** @file Compile the two original checked callers with exactly one registry dependency and no author checkout. */
import assert from "node:assert/strict";
import {chmod,copyFile,mkdir,readFile,readdir,rename,rm,symlink,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedCleanEnvironment,runCopied} from "../../tests/helpers/copied-fixture-install.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {openPortableRelease,readVerifiedFinVendor} from "./candidate-language-fin-archives.mjs";

const registry="registry+https://github.com/rust-lang/crates.io-index";
/**
 * Require the public crate to be selected by name at its exact version. The directory feed is
 * Cargo's replacement for crates.io; a path dependency has a different source even when its bytes match.
 *
 * @param graph - Cargo's resolved metadata.
 * @param lock - The app's generated Cargo.lock.
 * @param pkg - The independently checked public release entry.
 * @param dependencies - Authenticated third-party directory registry.
 */
export function checkedCargoResolution(graph,lock,pkg,dependencies)
{
	const app=graph.packages.find(p=>p.id===graph.resolve.root),component=graph.packages.find(p=>p.name===pkg.name);
	assert.deepEqual([app.name,app.source],["checked-consumer",null]);
	assert.deepEqual(app.dependencies.map(d=>[d.name,d.req,d.source,d.path??null]),[[pkg.name,"="+pkg.version,registry,null]]);
	assert.deepEqual(graph.resolve.nodes.find(n=>n.id===app.id).deps.map(d=>d.pkg),[component.id]);
	assert.deepEqual([component.version,component.source],[pkg.version,registry]);
	const wanted=Object.fromEntries(dependencies.packages.map(p=>[p.directory,p.checksum]));
	wanted[pkg.name+"-"+pkg.version]=pkg.artifacts[0].sha256;
	const selected=Object.fromEntries(rustLockPackages(lock).filter(p=>p.source).map(p=>{
		assert.equal(p.source,registry);return [p.name+"-"+p.version,p.checksum];
	}));
	assert.deepEqual(selected,wanted);
	assert.deepEqual(graph.packages.filter(p=>p.id!==app.id).map(p=>{assert.equal(p.source,registry);return p.name+"-"+p.version;}).sort(),Object.keys(wanted).sort());
	return {requested: [pkg.name+"="+pkg.version],selected,source: registry};
}
/**
 * Resolve and compile offline, discard the registry, caller sources and build tools, then execute both binaries twice.
 *
 * @param options - Fresh working directory, verified release, original programs, pinned tools and output oracle.
 */
export async function namedCheckedCargo(options)
{
	const {root,handoff,pkg,source,bounds,env,deps,check}=options;
	const build=join(root,"build"),app=join(build,"app"),home=join(build,"cargo-home"),tools=join(build,"tools"),target=join(build,"target");
	for(const d of [join(app,".cargo"),join(app,"src/bin"),home,tools])await mkdir(d,{recursive: true});
	const {lock,inner,members}=await openPortableRelease(handoff,pkg,pkg.name);
	const thirdParty=readVerifiedFinVendor(await readFile(deps.path),lock,deps.record);
	const vendor=join(build,"dependencies"),[file]=pkg.artifacts;
	const component=join(vendor,pkg.name+"-"+pkg.version);
	const install=async(dir,files)=>{
		for(const [path,data] of files)
		{
			assert.ok(path.split("/").every(p=>p&&p!=="."&&p!==".."));const dst=join(dir,path);
			await mkdir(dirname(dst),{recursive: true});await writeFile(dst,data,{flag: "wx"});
		}
	};
	await install(vendor,thirdParty.members);await install(component,members);
	await writeFile(join(component,".cargo-checksum.json"),canonicalJson({package: file.sha256,files: Object.fromEntries([...members].map(([n,b])=>[n,sha256(b)]))}),{flag: "wx"});
	assert.deepEqual((await readdir(vendor)).sort(),[...deps.record.packages.map(p=>p.directory),pkg.name+"-"+pkg.version].sort());
	await symlink("/usr/bin/ld",join(tools,"ld"));
	const linker=join(tools,"link-only");await writeFile(linker,'#!/bin/sh\nfor a do case "$a" in -c|-S|-E|-x*|*.c|*.cpp|*.s|*.S|@*) exit 65;; esac; done\nexec /usr/bin/cc "$@"\n');await chmod(linker,0o755);
	const ce={...copiedCleanEnvironment,PATH: tools,RUSTC: env.LEAN_BRIDGE_RUSTC,CARGO_HOME: home,CARGO_TARGET_DIR: target,CARGO_BUILD_JOBS: "1",CARGO_NET_OFFLINE: "true",CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER: linker};
	const selection=options.nestedSelection,features=[];
	if(selection)
	{
		assert.equal(pkg.name,"nestedcheckedrecords");assert.ok(["ordinary","reviewed"].includes(selection.route));assert.ok(["full","result-only"].includes(selection.mode));
		if(selection.mode==="result-only")features.push("result-only");if(selection.route==="reviewed")features.push("reviewed");
	}
	const manifest='[package]\nname="checked-consumer"\nversion="1.0.0"\nedition="2021"\n[dependencies]\n'+pkg.name+'="='+pkg.version+'"\n[profile.dev]\ndebug=0\nincremental=false\n'+(selection?'[features]\nresult-only=[]\nreviewed=[]\n':'');
	await writeFile(join(app,"Cargo.toml"),manifest);await writeFile(join(app,".cargo/config.toml"),'[source.crates-io]\nreplace-with="closed"\n[source.closed]\ndirectory='+JSON.stringify(vendor)+'\n');
	for(const [n,b] of [["consumer",source],["bounds",bounds]])await writeFile(join(app,"src/bin",n+".rs"),b);
	const observer=options.ticketObserver,binaries=["consumer","bounds"];
	if(observer)
	{
		assert.equal(pkg.name,"tariff-quotes");const dir=join(app,"src/bin/observed");await mkdir(dir);
		await writeFile(join(dir,"main.rs"),observer.program,{flag: "wx"});await writeFile(join(dir,"consumer.rs"),observer.application,{flag: "wx"});
		binaries.push("observed");
	}
	const cargo=async(...a)=>(await runCopied(env.LEAN_BRIDGE_CARGO,a,app,ce)).stdout;
	await cargo("generate-lockfile","--offline");const appLock=await readFile(join(app,"Cargo.lock"),"utf8");
	const resolution=checkedCargoResolution(JSON.parse(await cargo("metadata","--offline","--locked","--format-version","1")),appLock,pkg,deps.record);
	await cargo("build","--offline","--locked","--bins",...features.length?["--features",features.join(",")]:[]);assert.equal(await readFile(join(app,"Cargo.lock"),"utf8"),appLock);
	const rejected=options.checkRejected?await options.checkRejected(app,ce):undefined;
	const probes=options.checkInstalledRust?await options.checkInstalledRust(app,env,copiedCleanEnvironment,ce):undefined;
	assert.equal(await readFile(join(app,"Cargo.lock"),"utf8"),appLock);
	const bin=join(root,"bin"),moved=join(root,"relocated"),executables={},observations=[];await mkdir(bin);
	for(const n of binaries)
	{await copyFile(join(target,"debug",n),join(bin,n));executables[n]=sha256(await readFile(join(bin,n)));}
	await rm(build,{recursive: true});assert.deepEqual(await readdir(root),["bin"]);
	for(const relocated of [false,true])
	{
		if(relocated)await rename(bin,moved);const cwd=relocated?moved:bin;
		const run=n=>options.runInstalled?options.runInstalled(join(cwd,n),cwd):runCopied(join(cwd,n),[],cwd,copiedCleanEnvironment);
		const outputs=[];for(const n of binaries)outputs.push(await run(n));
		observations.push({relocated,outputs: check(...outputs)});
	}
	return {archive: file.sha256,source: sha256(source),bounds: sha256(bounds),registry: deps.record.sha256,inner,resolution,manifest: sha256(manifest),lock: sha256(appLock),executables,sourceRemoved: true,observations,...observer?{observer: sha256(observer.program),application: sha256(observer.application)}:{},...rejected?{rejected}:{},...probes?{probes}:{}};
}

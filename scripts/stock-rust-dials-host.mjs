/** @file Resolve only dials through a closed Cargo registry, remove build inputs, and execute both original callers twice. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installVerifiedRustCrate,rustLockPackages} from "../tests/helpers/rust-task-install.mjs";
import {checkDialsCargoGraph,dialsCratePair,rustCursorLine} from "./lib/candidate-rust-immediate-install.mjs";
import {runCheckedStockChild} from "./lib/stock-checked-child.mjs";
const [dir,rustc,cargo,...extra]=process.argv.slice(2);assert.ok(cargo&&!extra.length);const input=JSON.parse(await readFile(join(dir,"input.json"))),hash=async p=>sha256(await readFile(p)),raw=await readFile(join(dir,"handoff/package-set-receipt.json"));assert.equal(sha256(raw),input.receipt);const receipt=JSON.parse(raw),{component,provider}=dialsCratePair(receipt.packages);
const manifest='[package]\nname="dials-user"\nversion="1.0.0"\nedition="2021"\n[dependencies]\ndials="=1.0.0"\n[profile.dev]\ndebug=0\nincremental=false\n';assert.equal(sha256(manifest),"ef2fd77c8cb50951affbcf542e61b39de05bdec779ad74f33695156567acdd37");
const run=(command,args,cwd,env)=>execFileSync(command,args,{cwd,env,encoding: "utf8",timeout: 600000,maxBuffer: 12<<20}),version=run(rustc,["--version"],"/tmp",{}).trim(),tool=run(cargo,["--version"],"/tmp",{}).trim();assert.match(version,/^rustc 1\.90\.0 /u);assert.match(tool,/^cargo 1\.90\.0 /u);
const root=await mkdtemp("/tmp/stock-rust-dials-"),build=join(root,"build"),registry=join(build,"registry"),project=join(build,"app"),target=join(build,"target"),home=join(build,"cargo-home"),cold=join(root,"installed"),moved=join(root,"relocated");
try
{
	for(const d of [registry,join(project,"src/bin"),join(project,".cargo"),home,cold])await mkdir(d,{recursive: true});
	const seed=join(dir,"registry/rust-dependencies.tar.gz");assert.equal(await hash(seed),input.dependencies.sha256);run("/usr/bin/tar",["-xzf",seed,"-C",registry],"/tmp",{});const dependencies=join(registry,"dependencies");assert.deepEqual((await readdir(dependencies)).sort(),input.dependencies.packages.map(p=>p.directory));
	const inventory=async(root,prefix="")=>{
		const found={};for(const e of await readdir(join(root,prefix),{withFileTypes: true}))
		{
			const p=prefix?prefix+"/"+e.name:e.name,s=await lstat(join(root,p));assert.equal(s.isSymbolicLink(),false);if(s.isDirectory())Object.assign(found,await inventory(root,p));else
			{assert.ok(s.isFile());found[p]=await hash(join(root,p));}
		}return found;
	};
	for(const p of input.dependencies.packages)
	{
		const folder=join(dependencies,p.directory),bytes=await readFile(join(folder,".cargo-checksum.json")),checks=JSON.parse(bytes);assert.equal(sha256(bytes),p.manifestSha256);assert.equal(checks.package,p.checksum);assert.equal(Object.keys(checks.files).length,p.files);assert.deepEqual(await inventory(folder),{...checks.files,".cargo-checksum.json": p.manifestSha256});await rename(folder,join(registry,p.directory));
	}await rm(dependencies,{recursive: true});
	const inner={};for(const p of [provider,component])
	{
		const [a]=p.artifacts,archive=join(dir,"handoff",a.path);assert.equal(await hash(archive),a.sha256);const folder=await installVerifiedRustCrate(registry,p.name,p.version,archive,a.sha256,{PATH: "/usr/bin:/bin"}),bytes=await readFile(join(folder,"lean-bridge/package-receipt.json"));inner[p.role]=sha256(bytes);assert.equal(inner[p.role],input.inner[p.role]);
	}
	await writeFile(join(project,"Cargo.toml"),manifest,{flag: "wx"});await writeFile(join(project,".cargo/config.toml"),'[net]\noffline=true\n[source.crates-io]\nreplace-with="verified"\n[source.verified]\ndirectory='+JSON.stringify(registry)+'\n',{flag: "wx"});
	for(const id of ["original","boundary"])
	{const source=await readFile(join(dir,id+".rs"));assert.equal(sha256(source),input.callers[id]);await writeFile(join(project,"src/bin",id+".rs"),source,{flag: "wx"});}
	const env={PATH: dirname(rustc)+":/usr/bin:/bin",HOME: home,CARGO_HOME: home,CARGO_TARGET_DIR: target,CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1",CARGO_INCREMENTAL: "0",RUSTC: rustc,LEAN_PATH: "/unavailable",LEAN_SYSROOT: "/unavailable"},cargoRun=(...args)=>run(cargo,args,project,env);
	cargoRun("generate-lockfile","--offline");const lock=await readFile(join(project,"Cargo.lock")),metadata=JSON.parse(cargoRun("metadata","--locked","--offline","--format-version","1")),graph=checkDialsCargoGraph(metadata,component,provider),resolved=rustLockPackages(lock.toString()).filter(p=>p.source),expected=new Map(input.dependencies.packages.map(p=>[p.directory,p.checksum]));for(const p of [component,provider])expected.set(p.name+"-"+p.version,p.artifacts[0].sha256);assert.equal(resolved.length,expected.size);
	for(const p of resolved)
	{
		assert.equal(p.source,"registry+https://github.com/rust-lang/crates.io-index");assert.equal(p.checksum,expected.get(p.name+"-"+p.version));const entries=metadata.packages.filter(m=>m.name===p.name&&m.version===p.version);assert.equal(entries.length,1);assert.deepEqual([entries[0].source,entries[0].manifest_path],[p.source,join(registry,p.name+"-"+p.version,"Cargo.toml")]);
	}
	cargoRun("build","--bins","--locked","--offline","-j1");assert.deepEqual(await readFile(join(project,"Cargo.lock")),lock);const executables={};for(const id of ["original","boundary"])
	{await copyFile(join(target,"debug",id),join(cold,id));executables[id]=await hash(join(cold,id));}assert.notEqual(executables.original,executables.boundary);await rm(build,{recursive: true});await assert.rejects(lstat(build),{code: "ENOENT"});
	const observations={};for(const [phase,app] of [["installed",cold],["relocated",moved]])
	{
		if(phase==="relocated")
		{await rename(cold,moved);await assert.rejects(lstat(cold),{code: "ENOENT"});}const programs={};
		for(const id of ["original","boundary"])
		{
			assert.equal(await hash(join(app,id)),executables[id]);await writeFile(join(app,"state"),"open");const before=(await readdir("/tmp")).filter(n=>n.startsWith("lean-bridge-rust-")).sort(),stdout=runCheckedStockChild(join(app,id),[],app,{PATH: "/unavailable",HOME: app,TMPDIR: app,CARGO_HOME: "/unavailable",RUSTC: "/unavailable",LEAN_NUM_THREADS: "1",LANG: "C"});assert.equal(stdout,id==="original"?"":rustCursorLine);assert.equal(await readFile(join(app,"state"),"utf8"),"closed");assert.deepEqual((await readdir("/tmp")).filter(n=>n.startsWith("lean-bridge-rust-")).sort(),before);assert.deepEqual((await readdir(app)).sort(),["boundary","original","state"]);programs[id]={caller: input.callers[id],stdout,state: "closed"};
		}observations[phase]=programs;
	}assert.deepEqual(observations.installed,observations.relocated);
	console.log(canonicalJson({version,tool,rustc: await hash(rustc),cargo: await hash(cargo),receipt: input.receipt,archives: {component: component.artifacts[0].sha256,runtime: provider.artifacts[0].sha256},registry: input.dependencies.sha256,manifest: sha256(manifest),lock: sha256(lock),inner,resolved,graph,executables,sourceRemoved: true,normalExitCleanup: true,observations}));
}finally
{await rm(root,{recursive: true});}

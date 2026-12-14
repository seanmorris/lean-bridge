/** @file Compile the unchanged Gauge caller by package name, reject a foreign Pair, then execute both load orders at two source-free placements. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installVerifiedRustCrate} from "../tests/helpers/rust-task-install.mjs";
import {rustPairManifest,rustPairWrongOwner,checkStockRustPairGraph} from "./lib/stock-rust-pair-contract.mjs";
import {runCheckedStockChild} from "./lib/stock-checked-child.mjs";
const [dir,rustc,cargo,...extra]=process.argv.slice(2);assert.ok(cargo&&!extra.length);const input=JSON.parse(await readFile(join(dir,"input.json"))),hash=async p=>sha256(await readFile(p)),run=(cmd,args,cwd,env)=>execFileSync(cmd,args,{cwd,env,encoding: "utf8",timeout: 600000,maxBuffer: 12<<20});assert.deepEqual(input.packages.map(p=>p.name).sort(),["inspector","lean-bridge-task-runtime","workshop"]);const version=run(rustc,["--version"],"/tmp",{}).trim(),tool=run(cargo,["--version"],"/tmp",{}).trim();assert.match(version,/^rustc 1\.90\.0 /u);assert.match(tool,/^cargo 1\.90\.0 /u);const root=await mkdtemp("/tmp/stock-rust-pair-"),build=join(root,"build"),registry=join(build,"registry"),project=join(build,"app"),home=join(build,"cargo-home"),target=join(build,"target"),cold=join(root,"installed"),moved=join(root,"relocated");
try
{
	for(const d of [registry,join(project,"src"),join(project,".cargo"),home,cold])await mkdir(d,{recursive: true});const seed=join(dir,"rust-dependencies.tar.gz");assert.equal(await hash(seed),input.dependencies.sha256);run("/usr/bin/tar",["-xzf",seed,"-C",registry],"/tmp",{});const dependencies=join(registry,"dependencies");assert.deepEqual((await readdir(dependencies)).sort(),input.dependencies.packages.map(p=>p.directory));
	const inventory=async(root,prefix="")=>{
		const result={};for(const e of await readdir(join(root,prefix),{withFileTypes: true}))
		{
			const p=prefix?prefix+"/"+e.name:e.name,s=await lstat(join(root,p));assert.equal(s.isSymbolicLink(),false);if(s.isDirectory())Object.assign(result,await inventory(root,p));else
			{assert.ok(s.isFile());result[p]=await hash(join(root,p));}
		}return result;
	};
	for(const p of input.dependencies.packages)
	{
		const folder=join(dependencies,p.directory),raw=await readFile(join(folder,".cargo-checksum.json")),m=JSON.parse(raw);assert.equal(sha256(raw),p.manifestSha256);assert.equal(m.package,p.checksum);assert.equal(Object.keys(m.files).length,p.files);assert.deepEqual(await inventory(folder),{...m.files,".cargo-checksum.json": p.manifestSha256});await rename(folder,join(registry,p.directory));
	}await rm(dependencies,{recursive: true});const inner={};for(const p of input.packages)
	{
		const [a]=p.artifacts,file=join(dir,"archives",a.sha256+".crate");assert.equal(await hash(file),a.sha256);const folder=await installVerifiedRustCrate(registry,p.name,p.version,file,a.sha256,{PATH: "/usr/bin:/bin"});inner[p.name]=await hash(join(folder,"lean-bridge/package-receipt.json"));assert.equal(inner[p.name],input.inner[p.name]);
	}
	await writeFile(join(project,"Cargo.toml"),rustPairManifest,{flag: "wx"});await writeFile(join(project,".cargo/config.toml"),'[net]\noffline=true\n[source.crates-io]\nreplace-with="verified"\n[source.verified]\ndirectory='+JSON.stringify(registry)+'\n',{flag: "wx"});const source=await readFile(join(dir,"consumer.rs"));assert.equal(sha256(source),input.caller);await writeFile(join(project,"src/main.rs"),source,{flag: "wx"});const env={PATH: dirname(rustc)+":/usr/bin:/bin",HOME: home,CARGO_HOME: home,CARGO_TARGET_DIR: target,CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1",CARGO_INCREMENTAL: "0",RUSTC: rustc,RUSTFLAGS: "-Dwarnings -Ccodegen-units=1",LEAN_PATH: "/unavailable",LEAN_SYSROOT: "/unavailable"},cargoRun=(...a)=>run(cargo,a,project,env);cargoRun("generate-lockfile","--offline");const lock=await readFile(join(project,"Cargo.lock")),metadata=JSON.parse(cargoRun("metadata","--locked","--offline","--format-version","1")),graph=checkStockRustPairGraph(metadata,lock,input.packages),expected=new Map(input.dependencies.packages.map(p=>[p.directory,p.checksum]));for(const p of input.packages)expected.set(p.name+"-"+p.version,p.artifacts[0].sha256);assert.equal(graph.resolved.length,expected.size);for(const p of graph.resolved)
	{assert.equal(p.checksum,expected.get(p.name+"-"+p.version));const m=metadata.packages.filter(m=>m.name===p.name&&m.version===p.version);assert.equal(m.length,1);assert.equal(m[0].manifest_path,join(registry,p.name+"-"+p.version,"Cargo.toml"));}
	cargoRun("build","--locked","--offline","-j1");await writeFile(join(project,"src/main.rs"),Buffer.concat([source,Buffer.from(rustPairWrongOwner)]));let rejected;try
	{cargoRun("check","--locked","--offline","-j1");assert.fail("Cargo accepted a Pair from a different owner");}catch(e)
	{assert.equal(e.status,101);assert.equal(e.signal,null);const diagnostics=String(e.stderr);assert.match(diagnostics,/error\[E0308\]/u);assert.match(diagnostics,/Pair<Other>/u);rejected={caller: sha256(Buffer.concat([source,Buffer.from(rustPairWrongOwner)])),exitCode: e.status,diagnostics: sha256(diagnostics),wrongOwnerRejected: true};}
	await writeFile(join(project,"src/main.rs"),source);cargoRun("build","--locked","--offline","-j1");assert.deepEqual(await readFile(join(project,"Cargo.lock")),lock);const binary=join(cold,"application");await copyFile(join(target,"debug/host-consumer"),binary);const executable=await hash(binary);await rm(build,{recursive: true});await assert.rejects(lstat(build),{code: "ENOENT"});const observations={};for(const [phase,app] of [["installed",cold],["relocated",moved]])
	{
		if(phase==="relocated")
		{await rename(cold,moved);await assert.rejects(lstat(cold),{code: "ENOENT"});}assert.equal(await hash(join(app,"application")),executable);const calls={};for(const order of ["workshop-first","peer-first"])
		{
			const before=(await readdir("/tmp")).filter(n=>n.startsWith("lean-bridge-rust-")).sort(),stdout=runCheckedStockChild(join(app,"application"),[order],app,{PATH: "/unavailable",HOME: app,TMPDIR: app,CARGO_HOME: "/unavailable",RUSTC: "/unavailable",LANG: "C",LEAN_NUM_THREADS: "1"});assert.equal(stdout,order+": original Rc and error, copied fields, partial export rollback, independent peer retains final owner\n");assert.deepEqual((await readdir("/tmp")).filter(n=>n.startsWith("lean-bridge-rust-")).sort(),before);assert.deepEqual(await readdir(app),["application"]);calls[order]={caller: input.caller,stdout};
		}observations[phase]=calls;
	}assert.deepEqual(observations.installed,observations.relocated);console.log(canonicalJson({version,tool,rustc: await hash(rustc),cargo: await hash(cargo),archives: Object.fromEntries(input.packages.map(p=>[p.name,p.artifacts[0].sha256])),registry: input.dependencies.sha256,manifest: sha256(rustPairManifest),inner,graph,rejected,executable,sourceRemoved: true,normalExitCleanup: true,observations}));
}finally
{await rm(root,{recursive: true});}

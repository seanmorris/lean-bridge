/** @file Compile downstream Rust applications from a checksum-verified offline registry. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {homedir} from "node:os";
import {join} from "node:path";
import {canonicalJson, sha256} from "../../src/capsule/node.mjs";
import {runNativeTool as run} from "./native-effect-consumers.mjs";
import {installVerifiedRustCrate,rustLockPackages} from "./rust-task-install.mjs";

// Use the installed crate and the same application types as the runtime
// checks. No producer source or second implementation of the guide example.
const inspectDocs = async ({worker, peer, src, cargo, ce, component, route, receipt, dest}) => {
	const records = Boolean(peer);
	const guide = await readFile("docs/consume/rust.md","utf8");
	const heading = records ? "Pass a record containing your Rust objects" : "Call a function returned by Lean";
	const snippet = guide.split("### " + heading + "\n")[1].split("```rust\n")[1].split("```")[0];
	await run(cargo,["doc","--locked","--offline","--no-deps","-p",component],src,{...ce, RUSTDOCFLAGS: "-Dwarnings"});
	const page = async name => {
		const file = join(ce.CARGO_TARGET_DIR,"doc",component,"struct." + name + ".html");
		return (await readFile(file,"utf8")).replace(/<[^>]*>/gu,"").replace(/\s+/gu," ");
	};
	const closure = await page(records ? "ReturnedChoose" : "ReturnedRemember");
	assert.ok(closure.includes("value:") && closure.includes("on the binding thread"));
	assert.ok(closure.includes("HostCallError::Boundary(Fault::Closed)"));
	if(records)
	{
		const pair = await page("Pair");
		assert.match(pair,/lead:.*sample:.*sequence:.*spare:/u);
		assert.ok(pair.includes("after you drop the record"));
		assert.ok(pair.includes("Changing it leaves the record unchanged"));
		assert.equal(pair.includes("Original Rust application meter."),route === "reviewed");
		assert.match(await page("Reading"),/held:.*source_meter:.*spare_bytes:/u);
	}
	await mkdir(join(src,"examples"));
	await writeFile(join(src,"examples/guide.rs"), `#[allow(dead_code)]
mod example {
	include!("../src/main.rs");
	pub fn run() -> Result<(), Box<dyn std::error::Error>> {
		let api = Binding::<App>::new()?;
		${records ? "let left = Meter::create(23); let right = Meter::create(9);" : ""}
		${snippet}
		api.close()?;
		Ok(())
	}
}
fn main() { example::run().unwrap(); }
`);
	await run(cargo,["run","--locked","--offline","--example","guide",...worker ? ["--features","worker"] : []],src,ce);
	await mkdir(dest,{recursive: true});
	await writeFile(join(dest,route + ".json"),canonicalJson({
		route, receipt, guideSha256: sha256(snippet)
		, types: records ? ["ReturnedChoose","Pair","Reading"] : ["ReturnedRemember"]
	}));
};

/**
 * Install the verified component and runtime in a fresh offline Cargo project.
 *
 * @param options - Release, consumer source, toolchain and optional async feature.
 */
export const installRustHostApp=async options=>{
	const {root,out,receipt,worker=false,env,source,peer,component="workshop",preserveHandoff=false}=options;
	const pkg=receipt.packages.find(p=>p.role==="component");assert.equal(pkg?.name,component);
	const temp=await mkdtemp(join(root,"install-")),vendor=join(temp,"vendor"),src=join(temp,"consumer"),runtime=join(temp,"runtime");
	await mkdir(vendor);await mkdir(join(src,"src"),{recursive: true});await mkdir(join(src,".cargo"));await mkdir(runtime);
	const installed=new Map(),releases=[{out,receipt}];
	if(peer) releases.push(peer);
	for(const release of releases) for(const p of release.receipt.packages)
	{
		const [a]=p.artifacts;
		const prior=installed.get(p.name);
		if(prior)
		{
			assert.equal(p.role,"runtime");assert.equal(p.version,prior.version);assert.equal(a.sha256,prior.hash);continue;
		}
		const dir=await installVerifiedRustCrate(vendor,p.name,p.version,join(release.out,a.path),a.sha256,env);
		installed.set(p.name,{dir,hash: a.sha256,version: p.version});
	}
	if(!preserveHandoff) await rm(out,{recursive: true});
	const cache=join(env.CARGO_HOME??join(homedir(),".cargo"),"registry/cache"),indexes=await readdir(cache);
	const lock=await readFile(join(installed.get(component).dir,"Cargo.lock"),"utf8");
	for(const p of rustLockPackages(lock).filter(x=>x.source))
	{
		if(installed.has(p.name))
		{assert.equal(installed.get(p.name).hash,p.checksum);continue;}
		const name=p.name+"-"+p.version+".crate";let path;
		for(const index of indexes) if((await readdir(join(cache,index))).includes(name))
		{path=join(cache,index,name);break;}
		assert.ok(path,"Locked offline dependency missing: "+name);
		await installVerifiedRustCrate(vendor,p.name,p.version,path,p.checksum,env);
	}
	await writeFile(join(src,".cargo/config.toml"),'[source.crates-io]\nreplace-with="verified"\n[source.verified]\ndirectory='+JSON.stringify(vendor)+'\n');
	const dependency=JSON.stringify(component)+"="+JSON.stringify("="+pkg.version)+"\n";
	await writeFile(join(src,"Cargo.toml"),'[package]\nname="host-consumer"\nversion="1.0.0"\nedition="2021"\n[features]\nworker=[]\n[dependencies]\n'+dependency+(worker?'async-io="=2.6.0"\n':"")+(peer?'inspector="=1.0.0"\n':"")+'[profile.dev]\ndebug=0\nincremental=false\n');
	await copyFile(source,join(src,"src/main.rs"));
	const cargo=env.LEAN_BRIDGE_CARGO??"cargo",target=join(temp,"target");
	const ce={...env,CARGO_HOME: join(temp,"empty-home"),CARGO_NET_OFFLINE: "true",CARGO_TARGET_DIR: target,CARGO_BUILD_JOBS: "1",RUSTC: env.LEAN_BRIDGE_RUSTC??"rustc",RUSTFLAGS: "-Dwarnings -Ccodegen-units=1"};
	await run(cargo,["generate-lockfile","--offline"],src,ce);
	const flags=worker?["--features","worker"]:[];
	await run(cargo,["build","--locked","--offline","-j1",...flags],src,ce);
	if(options.docs && env.LEAN_BRIDGE_RUST_VALUE_DOCS_OUTPUT)
		await inspectDocs({worker, peer, src, cargo, ce, component, ...options.docs, dest: env.LEAN_BRIDGE_RUST_VALUE_DOCS_OUTPUT});
	const bin=join(runtime,"application");await rename(join(target,"debug/host-consumer"),bin);
	const isolate=async()=>{
		for(const path of [src,target,ce.CARGO_HOME,vendor])await rm(path,{recursive: true,force: true});
		return {PATH: "/no-tools",LD_LIBRARY_PATH: "",LEAN_NUM_THREADS: "1",TMPDIR: runtime};
	};
	return {temp,src,runtime,cargo,ce,bin,isolate};
};

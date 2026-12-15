/** @file Resolve two original component crates through Cargo and execute their consumer after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,readdir,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installVerifiedRustCrate,rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";

const app="rust-worker-probe",runtime="lean-bridge-task-runtime";
const manifest='[package]\nname="'+app+'"\nversion="1.0.0"\nedition="2021"\n[dependencies]\nworkshop="=1.0.0"\npeer="=1.0.0"\nasync-io="=2.6.0"\n[profile.dev]\ndebug=0\nincremental=false\n';
export const rustWorkerOutput=[
	"Box identity and Box-to-Dial handoff: 0"
	, "Box identity and Box-to-Dial handoff: 4294967295"
	, "typed factory error, retained callback error, deferred IO error, recovery"
	, "signed task boundaries, stream value/end/failure, idempotent cancellation, isolated close"
].join("\n")+"\n";
const run=(cmd,args,cwd,env)=>execFileSync(cmd,args,{cwd,env,timeout: 20*60_000,maxBuffer: 12<<20,encoding: "utf8"});
const single=a=>{assert.equal(a.length,1);return a[0];};
/**
 * Install the three first-party archives and each locked registry archive with Cargo checksums.
 *
 * @param vendor - Private, empty Cargo directory source.
 * @param bundles - The selected author and its independent peer's package data and directories.
 * @param env - Cargo registry cache containing the immutable third-party inputs.
 */
async function populate(vendor,bundles,env)
{
	const installed=new Map();
	for(const {dir,release} of bundles)for(const a of [release.component,release.runtime])
	{
		const cached=installed.get(a.path);
		if(cached)
		{assert.deepEqual(cached.a,a);continue;}
		const component=a===release.component,name=component?(bundles[0].release===release?"workshop":"peer"):runtime;
		const version=component?"1.0.0":"1.0.0-r"+release.support;assert.equal(a.path,"archives/"+name+"-"+version+".crate");
		const path=await installVerifiedRustCrate(vendor,name,version,join(dir,a.path),a.sha256,env);
		installed.set(a.path,{a,path});
	}
	assert.equal(installed.size,3);
	const cache=join(env.CARGO_HOME,"registry/cache"),indexes=await readdir(cache);
	const locations=new Map();
	for(const d of indexes)for(const name of await readdir(join(cache,d)))locations.set(name,join(cache,d,name));
	const deps=p=>rustLockPackages(p).filter(d=>d.source);
	const locks=[];
	for(const {release} of bundles)locks.push(deps(await readFile(join(installed.get(release.component.path).path,"Cargo.lock"),"utf8")));
	assert.deepEqual(locks[0],locks[1]);
	for(const {name,version,source,checksum} of locks[0])
	{
		assert.equal(source,"registry+https://github.com/rust-lang/crates.io-index");assert.match(checksum,/^[0-9a-f]{64}$/u);
		const file=name+"-"+version+".crate";
		if(name===runtime)
		{assert.equal(bundles[0].release.runtime.sha256,checksum);continue;}
		assert.ok(locations.has(file),"Missing locked crate: "+file);
		await installVerifiedRustCrate(vendor,name,version,locations.get(file),checksum,env);
	}
	return locks[0];
}
/**
 * Compile as a separate downstream user. Destroy the entire build environment before running;
 * then move the executable and remove the first deployment before its second run.
 *
 * @param bundles - Selected primary and peer release directories and verified package data.
 * @param source - Authenticated public program and its host-domain source.
 * @param env - Absolute Cargo, rustc and prepared third-party cache paths.
 */
export async function runRustWorkerClient(bundles,source,env)
{
	assert.equal(bundles.length,2);
	const root=await mkdtemp(join(tmpdir(),"rust-worker-client-")),build=join(root,"build"),cold=join(root,"first-install"),warm=join(root,"second-install");
	try
	{
		const vendor=join(build,"registry"),client=join(build,"app"),target=join(build,"target"),home=join(build,"empty-cargo");
		for(const d of [vendor,join(client,".cargo"),join(client,"src"),home])await mkdir(d,{recursive: true});
		const locked=await populate(vendor,bundles,env);
		await writeFile(join(client,".cargo/config.toml"),'[net]\noffline=true\n[source.crates-io]\nreplace-with="verified"\n[source.verified]\ndirectory='+JSON.stringify(vendor)+'\n');
		await writeFile(join(client,"Cargo.toml"),manifest);await writeFile(join(client,"src/main.rs"),source.main);await writeFile(join(client,"src/domain.rs"),source.domain);
		const ce={...env,CARGO_HOME: home,CARGO_TARGET_DIR: target,CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1",RUSTC: env.LEAN_BRIDGE_RUSTC,RUSTFLAGS: "-Dwarnings -Ccodegen-units=1"};
		const cargo=(...args)=>run(env.LEAN_BRIDGE_CARGO,args,client,ce);
		cargo("generate-lockfile","--offline");const lock=await readFile(join(client,"Cargo.lock")),graph=JSON.parse(cargo("metadata","--locked","--offline","--format-version","1"));
		const pkg=name=>single(graph.packages.filter(p=>p.name===name)),direct=p=>single(graph.resolve.nodes.filter(n=>n.id===p.id));
		assert.deepEqual(pkg(app).dependencies.map(d=>d.name).sort(),["async-io","peer","workshop"]);assert.equal(graph.resolve.root,pkg(app).id);
		const provider=pkg(runtime);assert.equal(provider.version,"1.0.0-r"+bundles[0].release.support);
		assert.deepEqual(direct(provider).features,["async","default","host-objects"]);
		for(const name of ["workshop","peer"])assert.equal(single(direct(pkg(name)).deps.filter(d=>d.pkg===provider.id)).pkg,provider.id);
		const deps=rustLockPackages(lock.toString()).filter(v=>v.source),released=bundles.map(({release})=>release.component);
		const originals=new Map(locked.map(d=>[d.name+"-"+d.version,d.checksum]));
		for(const a of released)originals.set(a.path.slice(9,-6),a.sha256);
		assert.equal(deps.length,originals.size);for(const d of deps)assert.equal(d.checksum,originals.get(d.name+"-"+d.version));
		cargo("build","--locked","--offline","-j1");assert.deepEqual(await readFile(join(client,"Cargo.lock")),lock);
		await mkdir(cold);await rename(join(target,"debug",app),join(cold,app));await rm(build,{recursive: true});
		const binary=sha256(await readFile(join(cold,app)));
		assert.doesNotMatch(run("ldd",[join(cold,app)],cold,{...env,LD_LIBRARY_PATH: ""}),/liblean|liblb_|not found/iu);
		const observe=async dir=>{
			const scratch=join(dir,"tmp");await mkdir(scratch);
			const env={PATH: "/no-tools",HOME: dir,TMPDIR: scratch,LANG: "C",LEAN_NUM_THREADS: "1",LD_LIBRARY_PATH: ""};
			const output=runCleanStockApplication(join(dir,app),[],{cwd: dir,env,timeout: 20*60_000,maxBuffer: 12<<20});
			assert.equal(output,rustWorkerOutput);return sha256(output);
		};
		const before=await observe(cold);await mkdir(warm);await rename(join(cold,app),join(warm,app));await rm(cold,{recursive: true});
		await assert.rejects(stat(cold),{code: "ENOENT"});assert.equal(sha256(await readFile(join(warm,app))),binary);
		const after=await observe(warm);assert.equal(after,before);
		return {binary,evidence: {input: sha256(source.main),domain: sha256(source.domain),manifest: sha256(manifest),lock: sha256(lock),registry: sha256(canonicalJson(deps)),provider: provider.version,components: released.map(a=>a.sha256),cold: before,relocated: after}};
	}
	finally
	{await rm(root,{recursive: true,force: true});}
}

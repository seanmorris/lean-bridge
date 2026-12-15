/** @file Resolve a source-free Cargo app from an offline, checksum-bearing directory registry. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {mkdir,mkdtemp,readFile,readdir,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {installVerifiedRustCrate,rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
const runtime="lean-bridge-task-runtime",app="dials-user",registry="registry+https://github.com/rust-lang/crates.io-index";
const manifest='[package]\nname="dials-user"\nversion="1.0.0"\nedition="2021"\n[dependencies]\ndials="=1.0.0"\n[profile.dev]\ndebug=0\nincremental=false\n';
export const rustCursorLine="counts:0,10000,10101,10101; first:0; factory:Dials.checked=factory; step:Dials.checkedNext=step; units:2; recovered:[0, 1]\n";
const single=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Verify the dependency edge from the cursor crate to its provider.
 *
 * @param graph - Resolved Cargo dependency graph.
 * @param component - Published component package.
 * @param provider - Package supplying the shared runtime.
 */
export function checkDialsCargoGraph(graph,component,provider)
{
	const find=name=>single(graph.packages.filter(p=>p.name===name)),node=p=>single(graph.resolve.nodes.filter(n=>n.id===p.id)),client=find(app),comp=find(component.name),prov=find(provider.name);
	assert.equal(graph.resolve.root,client.id);assert.deepEqual(client.dependencies.map(d=>d.name),[component.name]);assert.deepEqual(node(client).deps.map(d=>d.pkg),[comp.id]);
	const children=node(comp).deps.map(d=>single(graph.packages.filter(p=>p.id===d.pkg)).name).sort();
	assert.deepEqual(children,[runtime,"num-bigint","sha2"]);assert.deepEqual([node(prov).features,node(prov).deps],[[],[]]);
	assert.deepEqual([comp.source,comp.version,prov.source,prov.version],[registry,component.version,registry,provider.version]);
	return {direct: [component.name],componentDependencies: children,provider: {name: prov.name,version: prov.version,features: [],dependencies: []}};
}
/**
 * Select the component and provider crates from the published package set.
 *
 * @param packages - Packages supplied to the installed application.
 */
export function dialsCratePair(packages)
{
	assert.equal(packages.length,2);const component=single(packages.filter(p=>p.role==="component")),provider=single(packages.filter(p=>p.role==="runtime"));
	for(const p of packages)
	{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.artifacts.length,p.runtimeIdentity],["cargo","cargo","native-rust-io-v1",1,component.runtimeIdentity]);
		assert.equal(p.artifacts[0].path,"archives/"+p.name+"-"+p.version+".crate");assert.match(p.artifacts[0].sha256,/^[a-f0-9]{64}$/u);assert.ok(p.artifacts[0].bytes>0);
	}
	assert.deepEqual([component.name,component.version,provider.name,component.runtimeDelivery,provider.runtimeDelivery],["dials","1.0.0",runtime,"dependency","provided"]);
	assert.match(provider.version,/^1\.0\.0-r[a-f0-9]{64}$/u);assert.deepEqual(provider.requires,[]);
	assert.deepEqual(component.requires,[{ecosystem: "cargo",name: runtime,version: provider.version}]);return {component,provider};
}
/**
 * Install the Dials crates and run the original Cargo application.
 *
 * @param dir - Working directory for the selected host.
 * @param packages - Packages supplied to the installed application.
 * @param inputs - Pinned source files and tool inputs.
 * @param ir - Public binding IR for this author route.
 * @param ev - Elaboration evidence for the public declarations.
 */
export async function installRustDials(dir,packages,inputs,ir,ev)
{
	const {component,provider}=dialsCratePair(packages),env=process.env;
	const root=await mkdtemp(join(tmpdir(),"dials-consumer-"));
	try
	{
		const build=join(root,"build"),vendor=join(build,"registry"),project=join(build,"app"),home=join(build,"cargo-home"),target=join(build,"target"),moved=join(root,"installed");
		for(const d of [vendor,join(project,".cargo"),join(project,"src/bin"),home,moved])await mkdir(d,{recursive: true});
		const dirs={},inner={};for(const p of [provider,component])
		{
			const a=p.artifacts[0];assert.equal((await stat(join(dir,a.path))).size,a.bytes);
			const root=await installVerifiedRustCrate(vendor,p.name,p.version,join(dir,a.path),a.sha256,env);dirs[p.name]=root;
			const entry="lean-bridge/package-receipt.json",raw=await readFile(join(root,entry)),m=JSON.parse(raw);
			const sums=JSON.parse(await readFile(join(root,".cargo-checksum.json")));assert.equal(sums.package,a.sha256);
			assert.deepEqual(Object.keys(m.files).sort(),Object.keys(sums.files).filter(f=>f!==entry).sort());
			for(const [f,v] of Object.entries(m.files))assert.equal(v.sha256,sums.files[f]);
			assert.deepEqual([m.role,m.runtimeIdentity,m.supportId],[p.role,p.runtimeIdentity,provider.version.slice("1.0.0-r".length)]);
			inner[p.role]=sha256(raw);
		}
		const inside=p=>readFile(join(dirs.dials,p));assert.deepEqual(await inside("lean-bridge/binding-ir.json"),ir);assert.deepEqual(await inside("lean-bridge/elaboration.json"),ev);
		const api=await inside("src/lib.rs");assert.match(api.toString(),/pub use native::Cursor/u);assert.doesNotMatch(api.toString(),/\b(?:Task|Stream|Future)\b/u);
		const lock=rustLockPackages((await inside("Cargo.lock")).toString()),packagesByName=new Map();
		for(const x of lock.filter(p=>p.source))
		{
			assert.equal(x.source,registry);assert.match(x.checksum,/^[a-f0-9]{64}$/u);
			if(x.name===runtime)
			{assert.deepEqual([x.version,x.checksum],[provider.version,provider.artifacts[0].sha256]);continue;}
			const cache=join(env.CARGO_HOME,"registry/cache"),candidates=(await readdir(cache)).map(k=>join(cache,k,x.name+"-"+x.version+".crate"));
			const verified=[];for(const f of candidates)
			{try
			{assert.equal(sha256(await readFile(f)),x.checksum);verified.push(f);}catch(e)
			{if(e.code!=="ENOENT")throw e;}}
			assert.ok(verified.length,"Missing locked registry input "+x.name);await installVerifiedRustCrate(vendor,x.name,x.version,verified[0],x.checksum,env);
			packagesByName.set(x.name+"@"+x.version,x.checksum);
		}
		await writeFile(join(project,"Cargo.toml"),manifest);await writeFile(join(project,".cargo/config.toml"),'[net]\noffline=true\n[source.crates-io]\nreplace-with="verified"\n[source.verified]\ndirectory='+JSON.stringify(vendor)+'\n');
		for(const [id,code] of [["original",inputs.client],["boundary",inputs.boundary]])await writeFile(join(project,"src/bin",id+".rs"),code);
		const ce={...env,CARGO_HOME: home,CARGO_TARGET_DIR: target,CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1",RUSTC: env.LEAN_BRIDGE_RUSTC};
		for(const k of ["RUSTFLAGS","CARGO_ENCODED_RUSTFLAGS","RUSTC_WRAPPER","RUSTC_WORKSPACE_WRAPPER","CARGO_BUILD_TARGET"])delete ce[k];
		const cargo=(...args)=>execFileSync(env.LEAN_BRIDGE_CARGO,args,{cwd: project,env: ce,encoding: "utf8",maxBuffer: 12<<20,timeout: 600000});
		cargo("generate-lockfile","--offline");const appLock=await readFile(join(project,"Cargo.lock")),graph=JSON.parse(cargo("metadata","--locked","--offline","--format-version","1"));
		const checkedGraph=checkDialsCargoGraph(graph,component,provider);
		const resolved=rustLockPackages(appLock.toString()).filter(p=>p.source);
		for(const p of [component,provider])packagesByName.set(p.name+"@"+p.version,p.artifacts[0].sha256);
		for(const x of resolved)
		{assert.equal(x.source,registry);assert.equal(x.checksum,packagesByName.get(x.name+"@"+x.version));}
		for(const p of [component,provider])assert.ok(resolved.some(x=>x.name===p.name&&x.version===p.version));
		const tool=cargo("--version").trim(),rustc=execFileSync(env.LEAN_BRIDGE_RUSTC,["--version"],{encoding: "utf8"}).trim();
		assert.match(tool,/^cargo 1\.90\.0 /u);assert.match(rustc,/^rustc 1\.90\.0 /u);
		cargo("build","--bins","--locked","--offline","-j1");assert.deepEqual(await readFile(join(project,"Cargo.lock")),appLock);
		for(const k of ["original","boundary"])await rename(join(target,"debug",k),join(moved,k));
		await rm(build,{recursive: true});const runs={};
		for(const [id,code] of [["original",inputs.client],["boundary",inputs.boundary]])
		{
			await writeFile(join(moved,"state"),"open");
			const stdout=runCleanStockApplication(join(moved,id),[],{cwd: moved,env: {HOME: moved,PATH: "/no-producer-tools",TMPDIR: moved,LANG: "C",LEAN_NUM_THREADS: "1"},encoding: "utf8",timeout: 60000,maxBuffer: 1<<20});
			assert.equal(stdout,id==="original"?"":rustCursorLine);const state=await readFile(join(moved,"state"),"utf8");assert.equal(state,"closed");
			runs[id]={client: sha256(code),stdout,state};
		}
		return {tool,rustc,manifest: sha256(manifest),lock: sha256(appLock),inner,publicApi: sha256(api),resolved,runs,graph: checkedGraph};
	}finally
	{await rm(root,{recursive: true,force: true});}
}

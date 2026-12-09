/** @file Rebuild the immutable Rust host-worker releases twice and run independent relocated Cargo clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {basename,join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {rustWorkerHandoffs} from "./lib/candidate-rust-worker-handoffs.mjs";
import {runRustWorkerClient} from "./lib/candidate-rust-worker-client.mjs";
import {rustWorkerClientHash,rustWorkerRoutes,rustWorkerInputs,rustWorkerTrial} from "./lib/candidate-rust-worker-trials.mjs";

const [checkout,dest,...args]=process.argv.slice(2);assert.ok(checkout&&dest&&!args.length);
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};
clean();const inputs=await rustWorkerInputs(async p=>{const v=await readFile(join(cwd,p));assert.deepEqual(v,git("show",corpusCandidate+":"+p));return v;});
const main=await readFile(new URL("../tests/fixtures/candidate-rust-workers/main.rs",import.meta.url));
assert.equal(sha256(main),rustWorkerClientHash);const source={main,domain: git("show",corpusCandidate+":tests/fixtures/rust-host-members/archives.rs")};
if(dest==="--preflight")
{console.log("Verified "+Object.keys(inputs).length+" immutable Rust inputs and independent public caller.");process.exit(0);}
const out=resolve(dest);assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));
const verifier=process.env.GITHUB_SHA;assert.equal(process.env.GITHUB_ACTIONS,"true");assert.match(verifier,/^[a-f0-9]{40}$/u);
const tools={};
for(const [key,env] of [["cargo","LEAN_BRIDGE_CARGO"],["rustc","LEAN_BRIDGE_RUSTC"]])
{
	const bin=await realpath(process.env[env]),version=execFileSync(bin,["--version"],{encoding: "utf8"}).trim();
	assert.ok(version.startsWith(key+" 1.90.0 "));tools[key]={version,sha256: sha256(await readFile(bin))};
}
await mkdir(out);const crateDir=join(out,"crates");await mkdir(crateDir);const retained={},trials=[];
const write=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
for(const pass of ["first","second"])
{
	const scratch=await mkdtemp(join(out,"working-"+pass+"-")),folder=join(out,pass);await mkdir(folder);
	try
	{
		const [home,tmp,builds,obs]=["home","tmp","releases","observations"].map(n=>join(scratch,n));
		for(const d of [home,tmp,builds,obs])await mkdir(d);
		const env={...process.env,HOME: home,TMPDIR: tmp,XDG_CACHE_HOME: join(home,"cache"),GIT_CONFIG_NOSYSTEM: "1",CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1",LEAN_NUM_THREADS: "1",CMAKE_BUILD_PARALLEL_LEVEL: "1",MAKEFLAGS: "-j1",LEAN_BRIDGE_RUST_HOST_HANDOFFS: builds,LEAN_BRIDGE_RUST_WORKER_OBJECT_OUTPUT: obs};
		for(const k of ["LEAN_BRIDGE_RUST_WORKER_REPLAY","LEAN_BRIDGE_RUST_REPLAY_ROUTE","RUSTC_WRAPPER","RUSTC_WORKSPACE_WRAPPER"])delete env[k];
		console.log("Rust/"+pass+": clean build and installed candidate callers");
		let tap;try
		{tap=execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1","--test-name-pattern=Rust worker archives","tests/helpers/rust-host-packages.mjs"],{cwd,env,timeout: 65*60_000,maxBuffer: 12<<20});}
		catch(e)
		{console.error(String(e.stdout??"").slice(-12000));throw e;}
		const names=await readdir(builds);assert.equal(names.length,1);assert.match(names[0],/^cargo-host-releases-[A-Za-z0-9]+$/u);
		// The candidate test removed its producer, CLI, registry and build trees on return.
		assert.deepEqual((await readdir(tmp)).filter(n=>n.startsWith("cargo-host-acceptance-")),[]);
		const root=join(builds,names[0]),releases=await rustWorkerHandoffs(root),original={},clients={};
		for(const route of rustWorkerRoutes)
		{
			const dir=join(root,route),r=releases[route];
			for(const [f,ext] of [["package-set-receipt.json","json"],["package-set-receipt.json.sha256","sha256"]])
				await copyFile(join(dir,f),join(folder,route+"-receipt."+ext),constants.COPYFILE_EXCL);
			for(const art of [r.component,r.runtime])
			{
				const k=art.sha256+".crate",v={name: basename(art.path),bytes: art.bytes};
				if(Object.hasOwn(retained,k))
				{assert.deepEqual(retained[k],v);continue;}
				await copyFile(join(dir,art.path),join(crateDir,k),constants.COPYFILE_EXCL);retained[k]=v;
			}
		}
		for(const route of ["ordinary","reviewed"])
		{
			const raw=await readFile(join(obs,route+".json"));original[route]=JSON.parse(raw);
			assert.equal(raw.toString(),canonicalJson(original[route]));
			const bundles=[route,"peer"].map(r=>({dir: join(root,r),release: releases[r]}));
			clients[route]=await runRustWorkerClient(bundles,source,env);
		}
		const trial={releases,original,clients},semantic=rustWorkerTrial(trial,tap,inputs);trials.push(semantic);
		await write(join(folder,"trial.json"),trial);await writeFile(join(folder,"run.tap"),tap,{flag: "wx"});
		console.log("Rust/"+pass+" verified "+sha256(canonicalJson(semantic)));
	}finally
	{await rm(scratch,{recursive: true,force: true});}
	await assert.rejects(lstat(scratch),{code: "ENOENT"});
}
clean();assert.deepEqual(trials[0],trials[1]);assert.equal(Object.keys(retained).length,4);
const comparison={schemaVersion: 1,scope: "installed-rust-worker-crates",candidate: corpusCandidate,verifier,inputs,tools,client: rustWorkerClientHash,builds: trials.map(t=>sha256(canonicalJson(t))),crates: retained};
await write(join(out,"comparison.json"),comparison);console.log("Verified both independent Rust worker builds: "+sha256(canonicalJson(comparison)));

/** @file Vendor the candidate's exact third-party Cargo graph for the later, offline installed consumer. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile,mkdir,readFile,readdir,realpath,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [checkout,out,...extra]=process.argv.slice(2);assert.ok(out && !extra.length);
const candidate=await realpath(checkout),root=resolve(out),backend=join(candidate,"src/backends/rust");
const git=(...a)=>execFileSync("git",a,{cwd: candidate});assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
const lock=git("show",corpusCandidate+":src/backends/rust/sync-component.lock");assert.deepEqual(await readFile(join(backend,"sync-component.lock")),lock);
const cargo=process.env.LEAN_BRIDGE_CARGO,rustc=process.env.LEAN_BRIDGE_RUSTC;assert.ok(cargo && rustc);const env={...process.env,RUSTC: rustc,CARGO_BUILD_JOBS: "1"};
assert.match(execFileSync(cargo,["--version"],{env,encoding: "utf8"}),/^cargo 1\.90\.0 /u);
await mkdir(root);const vendor=join(root,"vendor"),cache=join(root,"consumer-cargo"),work=join(root,"warmup");
await mkdir(cache);await mkdir(work);await mkdir(join(work,"src"));await writeFile(join(work,"src/lib.rs"),"",{flag: "wx"});
await writeFile(join(work,"Cargo.toml"),'[package]\nname="lean-bridge-task-placeholder"\nversion="0.0.0"\nedition="2021"\n[dependencies]\nnum-bigint="=0.4.6"\nsha2="=0.10.9"\nlean-bridge-task-runtime={path='+JSON.stringify(join(backend,"task-runtime"))+',version="=0.1.0",default-features=false}\n',{flag: "wx"});
await copyFile(join(backend,"sync-component.lock"),join(work,"Cargo.lock"));
execFileSync(cargo,["vendor","--locked","--versioned-dirs",vendor],{cwd: work,env,stdio: ["ignore","ignore","inherit"],timeout: 240000});
const packages=lock.toString().split("[[package]]").filter(b=>b.includes('source = "registry+https://github.com/rust-lang/crates.io-index"')).map(b=>({
	name: b.match(/^name = "([^"]+)"$/mu)[1]
	, version: b.match(/^version = "([^"]+)"$/mu)[1]
	, checksum: b.match(/^checksum = "([a-f0-9]{64})"$/mu)[1]
}));
assert.deepEqual((await readdir(vendor)).sort(),packages.map(p=>p.name+"-"+p.version).sort());
for(const p of packages) assert.equal(JSON.parse(await readFile(join(vendor,p.name+"-"+p.version,".cargo-checksum.json"))).package,p.checksum);
// Use an empty Cargo home with this exact registry. The actual sources and
// prepared Lean archives still come exclusively from the original handoffs.
await writeFile(join(cache,"config.toml"),'[net]\noffline=true\n[source.crates-io]\nreplace-with="prepared-registry"\n[source.prepared-registry]\ndirectory='+JSON.stringify(vendor)+'\n',{flag: "wx"});
execFileSync(cargo,["metadata","--locked","--offline","--format-version","1"],{cwd: work,env: {...env,CARGO_HOME: cache},stdio: "ignore"});
assert.deepEqual(await readFile(join(work,"Cargo.lock")),lock);console.log("Offline registry ready: "+packages.length+" third-party crates; candidate lock "+sha256(lock));

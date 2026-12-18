/** @file Retain the checksum-locked third-party synchronous Cargo closure without compiling Rust or Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {rustLockPackages} from "../tests/helpers/rust-task-install.mjs";
import {prepareRustCorpusDependencies} from "../tests/helpers/type-corpus-rust.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),revision=execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim();assert.ok(["226b7fe8db2bfef130b0587bcfabd9b218e1f759","f3376a057d6bef9e0a88ea157d7e21c4245dfcf9"].includes(revision));assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);
const relative="src/backends/rust/sync-component.lock",lock=await readFile(join(cwd,relative));assert.deepEqual(lock,execFileSync("git",["show",revision+":"+relative],{cwd}));assert.equal(sha256(lock),"462dbe36b9617bef5c9d95b5586f0efa394999fa7e6e346f8ed67e272590757b");
const temporary=await mkdtemp(join(tmpdir(),"lb-rust-dials-registry-"));
try
{
	const root=join(temporary,"project"),runtime=join(cwd,"src/backends/rust/task-runtime");await mkdir(join(root,"src"),{recursive: true});await writeFile(join(root,"src/lib.rs"),"",{flag: "wx"});
	await writeFile(join(root,"Cargo.toml"),'[package]\nname="lean-bridge-task-placeholder"\nversion="0.0.0"\nedition="2021"\n[dependencies]\nnum-bigint="=0.4.6"\nsha2="=0.10.9"\nlean-bridge-task-runtime={path='+JSON.stringify(runtime)+',version="=0.1.0",default-features=false}\n',{flag: "wx"});await copyFile(join(cwd,relative),join(root,"Cargo.lock"));await mkdir(out);
	const record=await prepareRustCorpusDependencies({rustRoot: root,directory: temporary,handoff: out,environment: {...process.env,CARGO_BUILD_JOBS: "1"}}),expected=rustLockPackages(lock.toString()).filter(p=>p.source).map(p=>[p.name+"-"+p.version,p.checksum]).sort();assert.deepEqual(record.packages.map(p=>[p.directory,p.checksum]),expected);assert.equal(record.lockSha256,sha256(lock));await writeFile(join(out,"dependencies.json"),canonicalJson(record),{flag: "wx"});console.log("Verified synchronous Cargo dependency closure without compilation "+record.sha256);
}finally
{await rm(temporary,{recursive: true});}

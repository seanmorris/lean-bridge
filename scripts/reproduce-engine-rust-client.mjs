#!/usr/bin/env node
/**
 * Run the installed Rust client of the engine image check against one
 * release, first with an empty Cargo home and then after the locked fetch.
 * Run it as `node scripts/reproduce-engine-rust-client.mjs RELEASE`.
 *
 * RELEASE is a release directory that holds the Cargo package of the Shop
 * project the image check builds, with its package-set-receipt.json. The
 * client is the one scripts/check-engine-image.mjs runs. It unpacks the crate
 * and calls `cargo build --offline`.
 *
 * LEAN_BRIDGE_CARGO and LEAN_BRIDGE_RUSTC select the compiler, as they do in
 * the check. The second step runs scripts/warm-rust-task-deps.mjs, which
 * downloads the locked crates. Nothing outside a new temporary directory is
 * written. The result is one JSON line.
 *
 * @file
 */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readdir,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {promisify} from "node:util";
import {runConsumers} from "./lib/engine-consumers.mjs";
import {createDiagnostic,describeFailure} from "./lib/engine-failure.mjs";

const execute=promisify(execFile);
const root=resolve(process.argv[2]??"");
const receipt=JSON.parse(await readFile(join(root,"package-set-receipt.json"),"utf8"));
const crate=receipt.packages.find(pkg=>pkg.target==="cargo"&&pkg.role==="component");
assert.ok(crate,"The release holds no Cargo component package");
const packages=[{target: "cargo",name: crate.name,path: dirname(crate.artifacts[0].path),archives: crate.artifacts}];
const work=await mkdtemp(join(tmpdir(),"engine-rust-client-"));
const home=join(work,"cargo-home");
const diagnostic=createDiagnostic([[work,"<work>"],[root,"<release>"],[process.env.HOME,"<home>"]]);
// The client reads the Cargo home from the environment of this process.
process.env.CARGO_HOME=home;
/**
 * Run the installed client once in its own consumer directory.
 *
 * @param name - Directory name for this run.
 */
const client=async name=>{
	const consumer=join(work,name);
	try
	{
		const {profiles}=await runConsumers({root,packages,targets: ["cargo"],scenario: "rust",consumer});
		return {status: "passed",profiles};
	}
	catch(error)
	{
		const {message,process: run}=describeFailure(error,diagnostic);
		return {status: "failed",message,exitCode: run?.exitCode??null,stderr: run?.stderr??""};
	}
};
try
{
	await mkdir(home);
	const empty=await client("empty");
	// The step the workflow adds for the Rust rows: fetch the crates the lock names.
	await execute(process.execPath,[new URL("./warm-rust-task-deps.mjs",import.meta.url).pathname],{env: process.env});
	const cached=(await readdir(join(home,"registry/cache"),{recursive: true})).filter(name=>name.endsWith(".crate")).length;
	// From here on Cargo may not use the network at all.
	process.env.CARGO_NET_OFFLINE="true";
	const fetched=await client("fetched");
	console.log(JSON.stringify({empty,cratesFetched: cached,fetched}));
	process.exitCode=empty.status==="failed"&&fetched.status==="passed"?0:1;
}
finally
{await rm(work,{recursive: true,force: true});}

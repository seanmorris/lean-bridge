/** @file Test post-link deployment of two independent Dials builds. Exit 2 for a measured deployment failure. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {dialsDeploymentTrial} from "./lib/candidate-wit-dials-consumer.mjs";
import {dialsCaller,dialsDeploymentVerdict} from "./lib/candidate-wit-dials-verdict.mjs";

const [input,pin,out,flag,...extra]=process.argv.slice(2);
assert.ok(input&&out&&!extra.length&&[undefined,"--probe-repair","--occupied-origin"].includes(flag),"Expected two-build directory, trusted SHA-256 of author.json, absent output path and optional --probe-repair or --occupied-origin");assert.match(pin,/^[0-9a-f]{64}$/u);
const dir=await realpath(input),raw=await readFile(join(dir,"author.json"));assert.equal(sha256(raw),pin);
const author=JSON.parse(raw),runs={},wasm=await realpath(process.env.LEAN_BRIDGE_WASM_TOOLS??"/usr/local/bin/wasm-tools");
const caller=await readFile(new URL("../tests/fixtures/wit-sync-io/cursor.c",import.meta.url));assert.equal(sha256(caller),dialsCaller);
await assert.rejects(lstat(resolve(out)),{code: "ENOENT"});
const version=(bin,args)=>execFileSync(bin,args,{encoding: "utf8",env: {PATH: "/usr/bin:/bin",LC_ALL: "C"}}).split("\n")[0];
const tools={cc: version("/usr/bin/cc",["--version"]),pkgConfig: version("/usr/bin/pkg-config",["--version"]),wasmTools: version(wasm,["--version"])};
const inodes=new Set();
for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
{
	const handoff=join(dir,pass,route);assert.equal(await realpath(handoff),handoff);
	const archive=join(handoff,"archives/dials-1.0.0-wit-wasi.tar.gz");
	const s=await lstat(archive,{bigint: true});assert.ok(s.isFile()&&s.nlink===1n);const id=s.dev+":"+s.ino;assert.ok(!inodes.has(id),"Builds share an archive inode");inodes.add(id);
	const r=await dialsDeploymentTrial({handoff,route,ref: author.rows[pass][route],review: author.review,caller,wasm,probeRepair: flag==="--probe-repair",occupy: flag==="--occupied-origin"});
	(runs[pass]??={})[route]=r;console.log(pass+" "+route+": original "+r.initial.outcomes.private.exit+", moved "+r.relocated.outcomes.private.exit+", relinked "+r.relinked.outcomes.private.exit);
}
const result=dialsDeploymentVerdict(author,runs,flag==="--occupied-origin");
await writeFile(resolve(out),canonicalJson({schemaVersion: 1,scope: "local-wit-synchronous-iterator-deployment",producer: pin,author,tools,runs,...result}),{flag: "wx"});
if(result.status!=="passed")process.exitCode=2;

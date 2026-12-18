/** @file Replay both original uploaded trials, then compile fresh offline Cargo callers without Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {readTrialJson,assertTrialNames} from "./lib/candidate-trial-handoff.mjs";
import {rustPairInputs} from "./lib/candidate-rust-pair-inputs.mjs";
import {pairHash} from "./lib/candidate-rust-pair-archives.mjs";
import {readRustPairTrial} from "./lib/candidate-rust-pair-trial.mjs";
import {reinstallRustPair,rustPairOrigin,rustPairSpec} from "./lib/candidate-rust-pair-replay.mjs";
import {rustPairReceiptKeys} from "./lib/candidate-rust-pair-receipt.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);const cwd=await realpath(checkout);
const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const inputs=rustPairInputs(p=>git("show","HEAD:"+p));
for(const [p,h] of Object.entries(inputs.sources))assert.equal(sha256(await readFile(join(cwd,p))),h,p);
const source=await readFile(join(cwd,inputs.clients.rust.path)),load=p=>import(pathToFileURL(join(cwd,"tests/helpers/"+p+".mjs")));
const {installRustHostApp: install}=await load("rust-host-installed-app"),{runNativeTool: run}=await load("native-effect-consumers");
assert.equal(typeof install,"function");assert.equal(typeof run,"function");
if(dest==="--preflight")
{console.log("Verified frozen Rust Pair caller, Cargo installer and graph inputs");process.exit(0);}
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.LEAN_BRIDGE_LEAN_PREFIX,"/unavailable/candidate-lean");
await assert.rejects(lstat(process.env.LEAN_BRIDGE_LEAN_PREFIX),{code: "ENOENT"});
const bins={cache: await realpath(process.env.CARGO_HOME)},tools={};
for(const [name,key] of [["cargo","LEAN_BRIDGE_CARGO"],["rustc","LEAN_BRIDGE_RUSTC"]])
{
	const p=await realpath(process.env[key]);bins[name]=p;const version=execFileSync(p,["--version"],{encoding: "utf8"}).trim();assert.ok(version.startsWith(name+" 1.90.0 "));
	tools[name]={version,sha256: sha256(await readFile(p))};
}
const origin=fetchCandidateTrialOrigin(rustPairSpec,rustPairOrigin),a=origin.uploads.crates;
const records=await withBoundedCandidateArchive(a,null,160,async root=>{
	await assertTrialNames(root,["first","second","comparison.json"]);const comparison=await readTrialJson(join(root,"comparison.json"));
	assert.equal(pairHash(comparison),origin.comparison);assert.deepEqual([comparison.candidate,comparison.verifier,comparison.inputs,comparison.tools],[candidate,rustPairSpec.verifier,inputs,tools]);
	const checked={};for(const pass of ["first","second"])
{
		const t=await readRustPairTrial(join(root,pass),inputs);assert.deepEqual(t.routeHashes,origin.builds[pass]);
		checked[pass]=t;
}
	assert.deepEqual(comparison.trials,["first","second"].map(pass=>({pass,semantic: pairHash(checked[pass].semantic),original: checked[pass].original,routes: checked[pass].routeHashes})));
	assert.deepEqual(checked.first.semantic,checked.second.semantic);const {semantic}=checked.second,fresh={};
	for(const route of ["ordinary","reviewed"])
{
		fresh[route]=await reinstallRustPair({trial: join(root,"second"),route,release: semantic.releases,source,inputs,install,run,tools: bins});
		assert.deepEqual(fresh[route].calls,semantic.clients[route]);
		console.log(route+": authenticated both Rust Gauge builds and reinstalled both Cargo caller orders cold and relocated");
}
	return {comparison,semantic,fresh};
});
const r={
	schemaVersion: 1
	, scope: "installed-rust-gauge-pair-fields"
	, candidate
	, producer: rustPairSpec.verifier
	, hosted: origin.hosted
	, log: origin.log
	, comparison: origin.comparison
	, upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}
	, tools
	, records};
assert.equal(rustPairReceiptKeys(r,{...origin,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}}).length,2);
const raw=canonicalJson(r);await writeFile(resolve(dest),raw,{flag: "wx"});console.log("Verified independent Rust Pair receipt "+sha256(raw));

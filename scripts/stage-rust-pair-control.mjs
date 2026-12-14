/** @file Authenticate both original cold builds and retain the exact Gauge, Inspector and shared-runtime archives. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {rustPairOriginal} from "./lib/rust-pair-original.mjs";
import {rustPairInputs} from "./lib/candidate-rust-pair-inputs.mjs";
import {rustPairAuthority,rustPairReceiptHash} from "./lib/candidate-rust-pair-verification.mjs";
import {rustPairOrigin,rustPairSpec} from "./lib/candidate-rust-pair-replay.mjs";
import {readRustPairTrial} from "./lib/candidate-rust-pair-trial.mjs";
import {pairRoutes,pairHash} from "./lib/candidate-rust-pair-archives.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {restoreTrialHandoff,assertTrialNames,readTrialJson as read} from "./lib/candidate-trial-handoff.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),git=(...a)=>execFileSync("git",a,{cwd});assert.equal(cwd,await realpath(process.cwd()));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const old=rustPairOriginal(),inputs=rustPairInputs(p=>git("show","HEAD:"+p));for(const [p,h] of Object.entries(inputs.sources))assert.equal(sha256(await readFile(join(cwd,p))),h);
const origin=fetchCandidateTrialOrigin(rustPairSpec,rustPairOrigin),a=origin.uploads.crates;assert.deepEqual([origin.hosted,origin.log,origin.comparison,origin.builds],[old.hosted,old.log,old.comparison,rustPairAuthority.builds]);assert.deepEqual({id: a.id,bytes: a.size_in_bytes,digest: a.digest},old.upload);await mkdir(out);
await withBoundedCandidateArchive(a,null,160,async root=>{
	await assertTrialNames(root,["first","second","comparison.json"]);const comparison=await read(join(root,"comparison.json"));assert.deepEqual(comparison,old.records.comparison);assert.deepEqual(comparison.inputs,inputs);
	for(const pass of ["first","second"])
	{
		const t=await readRustPairTrial(join(root,pass),inputs),record=comparison.trials.find(t=>t.pass===pass);assert.deepEqual(t.semantic,old.records.semantic);assert.deepEqual(record,{pass,semantic: pairHash(t.semantic),original: t.original,routes: t.routeHashes});assert.deepEqual(t.routeHashes,origin.builds[pass]);
	}
	const inventory={};for(const route of pairRoutes)
	{
		const folder=join(out,route),handoff=join(folder,"handoff"),trial=join(root,"first");await mkdir(folder);await restoreTrialHandoff("crate",join(trial,"crates"),trial,route,handoff,inventory);const data={receipt: await read(join(handoff,"package-set-receipt.json")),ir: await read(join(trial,route+"-ir.json")),elaboration: await read(join(trial,route+"-elaboration.json"))};for(const [suffix,name] of [["ir","binding-ir.json"],["elaboration","host-export-evidence.json"]])await copyFile(join(trial,route+"-"+suffix+".json"),join(handoff,name));await writeFile(join(folder,"data.json"),canonicalJson(data),{flag: "wx"});
	}
	await writeFile(join(out,"consumer.rs"),await readFile(join(cwd,inputs.clients.rust.path)),{flag: "wx"});await writeFile(join(out,"origin.json"),canonicalJson({product,acceptance: rustPairReceiptHash,inputs,provenance: {hosted: old.hosted,log: old.log,comparison: old.comparison,upload: old.upload},semantic: old.records.semantic}),{flag: "wx"});console.log("Authenticated both original Rust Pair builds and all three handoffs.");
});

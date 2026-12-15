/** @file Independently authenticate both Rust builds before emitting a compact evidence receipt. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {replayRustWorkerArchive,rustWorkerSpec} from "./lib/candidate-rust-worker-replay.mjs";
import {repairedRustWorkerSpec} from "./lib/repaired-rust-worker-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {repairedRustWorkerPositions} from "./lib/repaired-rust-worker-installs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [run,job,out,...extra]=args,compile=extra.includes("--compile-client"),paths=extra.filter(p=>p!=="--compile-client");
assert.ok(/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&out&&paths.length<=1&&extra.length===paths.length+Number(compile),"Expected <run> <job> <new receipt> [original ZIP] [--compile-client]");
const spec=repair?repairedRustWorkerSpec:rustWorkerSpec,origin=fetchCandidateTrialOrigin(spec,{run: Number(run),job: Number(job)}),a=origin.uploads.crates;
assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id],[spec.tag+spec.verifier,a.workflow_run.head_repository_id]);
const proof=await withBoundedCandidateArchive(a,paths[0],112,root=>replayRustWorkerArchive(root,origin,(rev,p)=>execFileSync("git",["show",rev+":"+p]),repair||compile?process.env:null,repair?{product: workshopPackageProduct,verifier: spec.verifier}:{}));
const bytes=canonicalJson({...proof,hosted: {...origin.hosted,artifact: a.id,zip: a.digest,bytes: a.size_in_bytes},log: origin.log});
if(repair)await repairedRustWorkerPositions(JSON.parse(bytes));
await writeFile(out,bytes,{flag: "wx"});console.log("Verified independent Rust worker releases and relocated public Cargo consumers: "+sha256(bytes));

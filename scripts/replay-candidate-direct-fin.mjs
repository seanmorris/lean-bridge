/** @file Re-authenticate the exact C-family direct Fin upload, receipts, generated APIs and trials. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {directFinSpec,replayDirectFinArchive} from "./lib/candidate-direct-fin-replay.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [run,job,out,saved,...extra]=process.argv.slice(2);assert.ok(/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&out&&!extra.length,"Expected <run> <job> <new receipt> [original ZIP]");
const origin=fetchCandidateTrialOrigin(directFinSpec,{run: Number(run),job: Number(job)}),a=origin.uploads.native;
const evidence=await withBoundedCandidateArchive(a,saved,256,root=>replayDirectFinArchive(root,origin,p=>execFileSync("git",["show",corpusCandidate+":"+p])));
const bytes=canonicalJson({...evidence,hosted: {...origin.hosted,artifact: a.id,bytes: a.size_in_bytes,zip: a.digest},log: origin.log});
await writeFile(out,bytes,{flag: "wx"});console.log("Verified both C/C++ direct Fin builds and relocated public callers: "+sha256(bytes));

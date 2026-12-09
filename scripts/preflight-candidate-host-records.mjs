/** Locate versioned field callers and independently pinned reviews; do not grant installed evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {hostRecordInputs,recordFieldLanes} from "./lib/candidate-host-record-inputs.mjs";
const [lane,...rest]=process.argv.slice(2);assert.ok(!rest.length&&(!lane||Object.hasOwn(recordFieldLanes,lane)));
const root=new URL("../",import.meta.url),read=p=>execFileSync("git",["show",corpusCandidate+":"+p],{cwd:root});
const inputs=Object.fromEntries((lane?[lane]:Object.keys(recordFieldLanes)).map(k=>[k,hostRecordInputs(k,read)]));
console.log(JSON.stringify({candidate:corpusCandidate,scope:"inputs-only",inputs},null,2));

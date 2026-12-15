/** @file Build the selected local Composer archives; no package is sent to a registry. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,root,suite,...extra]=process.argv.slice(2);assert.ok(suite&&!extra.length);
const candidate=process.env.CANDIDATE;assert.ok([corpusCandidate,workshopPackageProduct].includes(candidate));
const run=(file,args)=>execFileSync(process.execPath,[fileURLToPath(new URL(file,import.meta.url)),...args],{stdio: "inherit"});
run("./run-candidate-composer-signatures.mjs",[checkout,root,suite,...candidate===workshopPackageProduct?["--repair"]:[]]);
if(candidate===workshopPackageProduct)run("./check-repaired-composer-signatures.mjs",[checkout,suite,root]);

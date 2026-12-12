/** @file Preflight the complete native PHP release without a Lean build or an evidence checkout. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath} from "node:fs/promises";
import {composerInputPins,composerInputs} from "./lib/repaired-composer-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [product,...extra]=process.argv.slice(2);assert.ok(product&&!extra.length);const cwd=await realpath(product);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
for(const suite of Object.keys(composerInputPins))console.log("php-"+suite+" repaired inputs "+(await composerInputs(cwd,suite)).identity);

/** @file Compare the two products' actual installed observations, without counting a historical witness twice. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {partitionRepairProgress,repairedWorkshopCases,repairedWorkshopSettlementCases} from "./lib/workshop-package-repair-observations.mjs";
import {repairedPortableReceipts,verifiedPortableRepairCases} from "./lib/repaired-portable-receipts.mjs";

assert.equal(process.argv.length,2);const cwd=fileURLToPath(new URL("../",import.meta.url));
const shape=rev=>execFileSync("git",["rev-parse",rev+":docs/type-surface.v1.json"],{cwd,encoding: "utf8"}).trim();
assert.equal(shape(workshopPackageProduct),shape(successorNpmProduct));
const previous=JSON.parse(execFileSync(process.execPath,["scripts/compare-unified-candidate-coverage.mjs","docs/evidence/successor-c601940","--full-worklist"],{cwd,maxBuffer: 64<<20}));
assert.equal(previous.product,successorNpmProduct);
const evidence=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url);
const raw=await readFile(new URL("npm-workshop-objects-hosted.json",evidence)),settlement=await readFile(new URL("workshop-settlements-hosted.json",evidence));
const current=[...repairedWorkshopCases(raw),...repairedWorkshopSettlementCases(raw,settlement)];
for(const suite of Object.keys(repairedPortableReceipts))
	current.push(...verifiedPortableRepairCases(suite,await readFile(new URL("portable-"+suite+".json",evidence))));
const summary=partitionRepairProgress(Object.keys(previous.matched),previous.remaining.map(r=>r.id),current);
assert.equal(summary.installable+previous.compilerOnly,previous.required);
console.log(JSON.stringify({product: workshopPackageProduct,earlierProduct: previous.product,...summary,earlierCompilerOnly: previous.compilerOnly,compilerControlsVerifiedOnRepair: 0},null,2));

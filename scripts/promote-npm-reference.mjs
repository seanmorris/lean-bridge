/** @file Apply a reviewed npm reference update only to the pending installed matrix. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {readTypeSurfaceContract} from "../src/adoption/type-surface.mjs";
import {npmReference, reconcileNpm} from "./lib/npm-reference.mjs";

const evidence = await npmReference();
const args = ["scripts/compare-package-repair-coverage.mjs", "--check", "--process-audits", "--reference-review"];
const audit = JSON.parse(execFileSync(process.execPath, args, {maxBuffer: 32 << 20}));
const npm = audit.referenceReview.rows.filter(row => /^(?:node-|browser-)/.test(row.id));
assert.deepEqual(npm.map(row => row.id).sort(), [...evidence.positions].sort());
const proposed = reconcileNpm(await readTypeSurfaceContract(), evidence);
await writeFile("docs/type-surface.v1.json", JSON.stringify(proposed, null, 2) + "\n");

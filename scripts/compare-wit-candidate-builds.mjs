/** @file Write a byte comparison of two independent WIT-only candidate dispatches. */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { canonicalJson } from "../src/capsule/node.mjs";
import { compareWitBuilds, readWitBuild } from "./lib/wit-clean-build-comparison.mjs";

const args = process.argv.slice(2);
assert.equal(args.length, 6, "Expected: <commit> <first-dir> <first-acceptance-sha256> <second-dir> <second-acceptance-sha256> <new-report>");
const [commit, first, firstPin, second, secondPin, output] = args;
assert.notEqual(firstPin, secondPin, "Supply receipts for two independent builds");
const report = compareWitBuilds(await readWitBuild(commit, first, firstPin), await readWitBuild(commit, second, secondPin));
await writeFile(output, canonicalJson(report), {flag: "wx"});
console.log(report.status + ": " + output);
if(report.status !== "identical") process.exitCode = 1;

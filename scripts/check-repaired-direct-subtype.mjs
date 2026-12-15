/** @file Verify the same candidate image that will be retained as two original Actions uploads. */
import assert from "node:assert/strict";
import {realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {inspectRepairedDirectSubtype} from "./lib/repaired-direct-subtype-builds.mjs";
const [candidate,root,...extra]=process.argv.slice(2);assert.ok(root&&!extra.length);
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(await realpath(candidate),await realpath(join(process.env.GITHUB_WORKSPACE,"candidate")));
const result=await inspectRepairedDirectSubtype(await realpath(candidate),await realpath(root),process.env.GITHUB_SHA);
console.log("Repaired direct Subtype cold builds and published package contents "+sha256(canonicalJson(result)));

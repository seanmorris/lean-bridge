#!/usr/bin/env node
/**
 * Refresh the type-surface source pins of every live file the #2511 build isolation stack changed.
 * The paths are the pinned files outside docs/evidence that differ from the branch base, and each
 * takes the digest of its committed bytes. Support data, shapes, observations, and evidence ids stay
 * exactly as they were; the build isolation ledger records the inventory's own transition.
 *
 * Usage: node scripts/refresh-build-isolation-pins.mjs.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { sha256 } from "../src/capsule/node.mjs";
import {
	dependentCheckedRecordPromotionCurrentSourcePaths
	, reconcileDependentCheckedRecordSourcePins
} from "../tests/helpers/dependent-checked-record-promotion.mjs";

const inventoryPath = "docs/type-surface.v1.json";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 26 }).trim();
assert.deepEqual(process.argv.slice(2), []
	, "Usage: refresh-build-isolation-pins.mjs");
const baseline = git("merge-base", "origin/master", "HEAD");
const changed = git("diff", "--name-only", "--diff-filter=AM", baseline, "HEAD")
	.split("\n").filter(path => path && path !== inventoryPath);
const inventory = JSON.parse(await readFile(inventoryPath, "utf8"));
const paths = dependentCheckedRecordPromotionCurrentSourcePaths(inventory, changed).sort();
assert.ok(paths.length > 0, "No pinned live source changed");
// Pins name committed bytes, so every refreshed path must be clean.
assert.equal(git("status", "--porcelain", "--", ...paths), "", "Commit the pinned sources first");
const digests = new Map();
for(const path of paths) digests.set(path, sha256(await readFile(path)));
const reconciled = reconcileDependentCheckedRecordSourcePins(inventory, digests);
for(const key of ["profiles", "shapes", "families", "observations", "stages"])
	assert.deepEqual(reconciled.inventory[key], inventory[key], key);
assert.deepEqual(reconciled.inventory.evidence.map(item => item.id)
	, inventory.evidence.map(item => item.id));
await writeFile(inventoryPath, `${JSON.stringify(reconciled.inventory, null, 2)}\n`);
process.stdout.write(`Refreshed ${reconciled.refreshed} citations of ${paths.length} live sources changed since ${baseline.slice(0, 7)}.\n`);

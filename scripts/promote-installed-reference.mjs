/** @file Apply only the positions reviewed against the repaired release. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { readTypeSurfaceContract } from "../src/adoption/type-surface.mjs";
import { installedReference } from "./lib/installed-reference.mjs";
import { reconcileNpm as reconcileInstalled } from "./lib/npm-reference.mjs";
import { requireCompleteProcessAudit } from "./lib/stock-process-reconciliation.mjs";

const args = ["scripts/compare-package-repair-coverage.mjs", "--check", "--process-audits", "--ids"];
const report = JSON.parse(execFileSync(process.execPath, args, { maxBuffer: 32 << 20 }));
assert.equal(report.product, "f3376a057d6bef9e0a88ea157d7e21c4245dfcf9");
assert.equal(report.installable, 6698);
assert.equal(report.compilerControlsVerifiedOnRepair, 34);
requireCompleteProcessAudit(report.processAuditIndex, report.installable);
const evidence = await installedReference(report.processAuditIndex);
const inventory = await readTypeSurfaceContract();
const proposed = reconcileInstalled(inventory, evidence);
await writeFile("docs/type-surface.v1.json", JSON.stringify(proposed, null, 2) + "\n");

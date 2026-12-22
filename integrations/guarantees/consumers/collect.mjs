/** @file Collect the installed clients for one package target in a new directory. */
import { resolve } from "node:path";
import { collectTarget } from "./collect-target.mjs";

const [target, root, out] = process.argv.slice(2);
if(process.argv.length !== 5) throw new Error("Expected TARGET PACKAGE_ROOT NEW_DIRECTORY");
const report = await collectTarget(target, resolve(root), resolve(out));
console.log(JSON.stringify(report, null, 2));
if(report.issues.length) process.exitCode = 1;

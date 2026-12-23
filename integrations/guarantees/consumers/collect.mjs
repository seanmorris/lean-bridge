/** @file Collect the installed clients for one package target in a new directory. */
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { collectTarget } from "./collect-target.mjs";
import { bridgeRevision } from "./fixture-source.mjs";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { "from-gates": { type: "boolean" } } });
if(positionals.length !== 3) throw new Error("Expected TARGET PACKAGE_ROOT NEW_DIRECTORY [--from-gates]");
const [target, root, out] = positionals;
const revision = values["from-gates"] ? bridgeRevision() : null;
const report = await collectTarget(target, resolve(root), resolve(out), { revision });
console.log(JSON.stringify(report, null, 2));
if(report.issues.length) process.exitCode = 1;

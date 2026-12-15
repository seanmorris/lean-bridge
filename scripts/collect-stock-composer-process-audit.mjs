/** @file Verify each original and repaired Composer application report before retaining a compact receipt. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkComposerProcessAudit,composerAuditSuites} from "./lib/stock-composer-process-audit.mjs";

const [dir,out,...extra]=process.argv.slice(2),results={control: {},repair: {}};
assert.ok(out&&!extra.length);
for(const suite of composerAuditSuites)
{
	results.control[suite]=await readFile(join(dir,suite+"-control.json"));
	results.repair[suite]=await readFile(join(dir,"php-"+suite+".json"));
}
const bytes=canonicalJson(await checkComposerProcessAudit(results));
await writeFile(out,bytes,{flag: "wx"});
console.log("Verified 24 Composer installations across both release cohorts",sha256(bytes));

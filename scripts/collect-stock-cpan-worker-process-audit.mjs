/** @file Preserve 32 fresh guarded Perl worker applications and two independently measured complete installer inventories. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockWorkerCombinations} from "./lib/repaired-cpan-worker-consumers.mjs";
import {compareStockCpanWorkerInventories} from "./lib/stock-cpan-worker-inventory.mjs";
import {cpanWorkerAuditCommit,cpanWorkerAuditSources,cpanWorkerAuditBaselines,checkStockCpanWorkerProcessAudit} from "./lib/stock-cpan-worker-process-audit.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const records={},sourceBytes={};
const read=async name=>{const raw=await readFile(join(root,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
for(const mode of ["control","repair"])
{
	records[mode]=[];for(const parts of stockWorkerCombinations)records[mode].push(await read(["perl-worker",mode,...parts].join("-")+".json"));
}
for(const [path,pin]of Object.entries(cpanWorkerAuditSources))
{
	const raw=execFileSync("git",["show",cpanWorkerAuditCommit+":"+path]);assert.equal(sha256(raw),pin);sourceBytes[path]=raw.toString("utf8");
}
const repeats=await Promise.all([1,2].map(n=>read("perl-inventory-repeat-"+n+".json"))),diagnostics={repeats,differences: compareStockCpanWorkerInventories(...repeats.map(r=>r.inventory))};
const result={schemaVersion: 1,scope: "strict-stock-cpan-worker-runtime-replays",sourceCommit: cpanWorkerAuditCommit,sources: cpanWorkerAuditSources,sourceBytes,baselines: cpanWorkerAuditBaselines,records,diagnostics};
checkStockCpanWorkerProcessAudit(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified32 guarded Perl worker applications and classified repeated installer metadata "+sha256(raw));

/** @file Retain actual guarded original/repaired Rust stock replays only after independently requalifying their complete existing contracts. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {rustStderrAuditKeys,rustStderrGuardCommit,rustStderrAuditVerifier,rustStderrAuditBaselines,readRustStderrAuditSources,rustStderrBaseline,checkStockRustStderrAudit} from "./lib/stock-rust-stderr-audit.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const records={};for(const key of rustStderrAuditKeys)
{
	const [name,route,mode]=key.split("/"),raw=await readFile(join(root,[name,route,mode].join("-")+".json")),stock=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(stock));const before=rustStderrBaseline(name,mode),old=name==="pair"?before.stock[route]:before.records[route].stock;records[key]={baseline: sha256(canonicalJson(old)),stock};
}const result={schemaVersion: 1,scope: "strict-stock-rust-runtime-stderr-replays",guardCommit: rustStderrGuardCommit,verifier: rustStderrAuditVerifier,sources: readRustStderrAuditSources(),baselines: rustStderrAuditBaselines,records};checkStockRustStderrAudit(result);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified twelve complete original/repaired Rust stock replays under strict process diagnostics "+sha256(raw));

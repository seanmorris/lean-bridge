/** @file Requalify fresh exact-archive Rust stock replays under the strict successful-exit stderr guard. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockRustDials,compareStockRustDials} from "./stock-rust-dials.mjs";
import {checkStockRustJournal,compareStockRustJournal} from "./stock-rust-journal.mjs";
import {checkStockRustPair,compareStockRustPair} from "./stock-rust-pair.mjs";
const hash=v=>sha256(canonicalJson(v));
export const rustStderrGuardCommit="e19a306ffcd7cb2df84611d8b7cc86024b7acbad";
export const rustStderrAuditVerifier="1824771f0cddd0396e3e34725b579cb2c9c3fc0e";
export const rustStderrAuditSources={
	"scripts/lib/stock-checked-child.mjs": "f176e941a3b0832ababd47fdd0baede6556e5e7dcebd221840f25757100fbdba"
	, "scripts/stock-rust-dials-host.mjs": "e2cef956510537372297970b2c76d974e5193af849d42e2d3bb2e74254e0b0bc"
	, "scripts/reinstall-rust-dials.mjs": "19e9f649a72919b1c3aab107f15d835f50a83df8fe3f30394ff9307a66b04575"
	, "scripts/stock-rust-journal-host.mjs": "0dd78459b1e8681fa1113e6b7a9cbaa20ce8e20feabb7b901eb344e09fbadaf0"
	, "scripts/reinstall-rust-journal.mjs": "3f2051cac92516969b13ba39aacd4d69cf802f4e93ff2b77c5981276252e93b9"
	, "scripts/stock-rust-pair-host.mjs": "6df8f5dd2d73266b156562a5beeee325c93ebcec649adfb2243b384f3c1ed333"
	, "scripts/reinstall-rust-pair.mjs": "e6010ed2a52805656a26b129e83df69665a535d6365296475aa9cd875c5f271e"
};
export const rustStderrAuditBaselines={
	"rust-dials-control.json": "b215d1bbe7a1edb7ff175f0bb141f251de267c42e3d48ee96007a5b8f5a3f94f"
	, "rust-dials-installs.json": "2da273914ead1a652a859e93fea9ca08c5ca723f05ed52ee6d09394d456c51fd"
	, "rust-journal-control.json": "0677a77ea923a7c8574ca3252540d92bfbef2e270f452a298fbf6cfd87f61be4"
	, "rust-journal-installs.json": "4cd0ae44fcaf9c45790b1bfd71732bdcc83aa24113c35937c0ce43cc092c2d81"
	, "rust-pair-control.json": "a90702ca6e42487da4202be5881e8aaf8309ad6d03f77a0184a8d2fed413df8a"
	, "rust-pair-installs.json": "85bbd2f5da61421ce0a06214255d448514c54f4eff19249c20afb2c69365bae9"
};
/** Require the actual guarded worker and transfer sources, rather than a claimed empty-stderr flag in a report. */
export function readRustStderrAuditSources()
{
	return Object.fromEntries(Object.entries(rustStderrAuditSources).map(([path,wanted])=>{
		const actual=sha256(readFileSync(new URL("../../"+path,import.meta.url)));assert.equal(actual,wanted,path);return [path,actual];
	}));
}
/**
 * Read the exact already accepted original/repaired full package/stock records for one audited Rust contract.
 *
 * @param name - Dials, Journal or the Gauge/Inspector pair.
 * @param mode - Original control or repaired release.
 */
export function rustStderrBaseline(name,mode)
{
	const file="rust-"+name+"-"+(mode==="control"?"control":"installs")+".json",raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),rustStderrAuditBaselines[file]);assert.equal(raw.toString(),canonicalJson(r));return r;
}
export const rustStderrAuditKeys=["dials","journal","pair"].flatMap(name=>["control","repair"].flatMap(mode=>(name==="pair"?["ordinary","reviewed"]:["ordinary-source","reviewed-ir"]).map(route=>[name,route,mode].join("/"))));
/**
 * Revalidate all twelve complete stock receipts; only independently checked binary/negative-compiler path hashes may differ.
 *
 * @param audit - Actual new stock executions and their source/baseline identities, not additional installed coverage.
 */
export function checkStockRustStderrAudit(audit)
{
	assert.deepEqual(Object.keys(audit).sort(),["baselines","guardCommit","records","schemaVersion","scope","sources","verifier"]);assert.deepEqual([audit.schemaVersion,audit.scope,audit.guardCommit,audit.verifier,audit.sources,audit.baselines],[1,"strict-stock-rust-runtime-stderr-replays",rustStderrGuardCommit,rustStderrAuditVerifier,rustStderrAuditSources,rustStderrAuditBaselines]);assert.deepEqual(Object.keys(audit.records).sort(),[...rustStderrAuditKeys].sort());for(const key of rustStderrAuditKeys)
	{
		const [name,route,mode]=key.split("/"),before=rustStderrBaseline(name,mode),row=audit.records[key];assert.deepEqual(Object.keys(row).sort(),["baseline","stock"]);const old=name==="pair"?before.stock[route]:before.records[route].stock;assert.equal(row.baseline,hash(old));if(name==="pair")
		{checkStockRustPair(row.stock,before.records[route].opened,before.records.peer.opened,route);compareStockRustPair(old,row.stock);}else
		{
			const record=before.records[route];if(name==="dials")
			{checkStockRustDials(row.stock,record.opened,before.sources,route,record.data.receipt);compareStockRustDials(old,row.stock);}else
			{checkStockRustJournal(row.stock,record.opened,before.sources,record.data.receipt);compareStockRustJournal(old,row.stock);}
		}
	}return audit;
}

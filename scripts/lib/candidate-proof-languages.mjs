/** @file Check the installed Ruby or Rust erasure caller and its exact toolchain. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { validateDirectProofErasureLanguageClosure } from "../../tests/helpers/direct-proof-erasure-language-report.mjs";
import { checkRustVendor } from "./candidate-rust-corpus.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const languages={
	ruby: ["ruby 3.3.12 (2026-07-16 revision 0581089df9) [x86_64-linux]","directprooferasure-1.0.0-x86_64-linux.gem","7d063f4f5bc0cd24006aa08b955bedfc8fc33aa612694f98f4283823fadaeb09"]
	, rust: ["rustc 1.90.0 (1159e78c4 2025-09-14)","directprooferasure-1.0.0.crate","2e50e8d9209f86d0ecc3cb7fa020ed4a8007fe614e00832a106db67af76207d0"]
};

/**
 * Check that the direct-proof evidence is a run of the pinned public caller,
 * not just a successful method lookup or a compiler version in a job title.
 *
 * @param profile - Reviewed language.
 * @param record - Installed proof caller, toolchain and rejection.
 */
export function checkProofLanguage(profile,record)
{
	const [version,name,caller]=languages[profile]; assert.equal(record.version,version); assert.equal(record.caller,caller);
	assert.equal(record.archive,"archives/"+name); validateDirectProofErasureLanguageClosure(profile,record.closure);
	assert.deepEqual(record.executions,[{checks: 1005,relocated: false},{checks: 1005,relocated: true}]);
	assert.equal(record.negative.rejected,true); assert.equal(record.negative.relocated,profile==="ruby");
	if(profile==="ruby")
	{
		assert.equal(record.closure.interpreterSha256,"5705533003a8ca00e6359e2430ddf7a1737eb439983e1e1a4236d0396ec8771e");
		assert.match(record.negative.diagnostic,/wrong number of arguments.*given 3.*expected 1/iu);
		assert.equal(record.vendor,null);
	}
	else
	{
		assert.equal(record.closure.compilerSha256,"e6abf55ab1859e7c990be77fd593f51661ea99fb2fde626ae9f4108aaa34e7fa");
		assert.equal(record.closure.cargoSha256,"51de284e8bb0d03dcee595a0fb1cb3a952fe9e7e4b953a8b1467b7f71725b561");
		assert.match(record.negative.diagnostic,/E0061/u); assert.match(record.negative.diagnostic,/1 argument but 3 arguments were supplied/u);
		assert.match(record.vendor.sha256,/^[a-f0-9]{64}$/u); assert.match(record.vendor.lock,/^[a-f0-9]{64}$/u);
		assert.ok(record.vendor.packages>=2);
	}
}

/**
 * Run inside the authenticated extraction, after the candidate checker.
 *
 * @param profile - Ruby or Rust.
 * @param report - Original route report.
 * @param log - Job output authenticated by the replay.
 * @param records - Directory containing the original package handoff.
 */
export function proofLanguageRecord(profile,report,log,records)
{
	const [version,name]=languages[profile]; assert.ok(log.toString().split(/\r?\n/u).some(s=>s.endsWith("Z "+version)));
	const [pkg]=report.receipt.packages, archive="archives/"+name; assert.equal(pkg.artifacts[0].path,archive);
	const item=report.observation; let vendor=null;
	if(profile==="rust")
	{
		const lock=execFileSync("tar",["-xOzf",join(records,"handoff",archive),"directprooferasure-1.0.0/Cargo.lock"]);
		const deps=report.dependencies; assert.equal(deps.lockSha256,sha256(lock));
		checkRustVendor(lock,deps,p=>execFileSync("tar",["-xOzf",join(records,"dependencies",deps.archive),"dependencies/"+p+"/.cargo-checksum.json"]));
		vendor={sha256: deps.sha256,lock: deps.lockSha256,packages: deps.packages.length};
	}
	const record={version,archive,caller: item.consumerSha256,closure: item.closure,executions: item.executions,negative: item.negativeProofArgument,vendor};
	checkProofLanguage(profile,record); return record;
}

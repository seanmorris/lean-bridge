/** @file Bind offline Rust runs to the exact crate, installed caller, lock and dependency archive. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const rustFixtures={
	callables: ["CALLABLE","callables-api",8,"installed Rust callbacks and returned closures preserve all nineteen primitives on both source paths"]
	, "structured-callables": ["STRUCTURED_CALLABLE","structured-api",11,"installed Rust structured callbacks preserve nested values, panic cleanup and source-free closures"]
	, compounds: ["COMPOUND","compounds-api",11,"installed Rust compounds preserve copied values on both source paths"]
};
const validHash=s=>assert.match(s,/^[a-f0-9]{64}$/u);
/**
 * Match every registry package in the embedded Cargo.lock to exactly one
 * vendored checksum manifest. A digest of an unrelated vendor bundle is insufficient.
 *
 * @param lock - Cargo.lock from inside the installed crate.
 * @param vendor - Candidate dependency receipt.
 * @param manifest - Reader for a single checksum manifest in the retained vendor tarball.
 */
export function checkRustVendor(lock,vendor,manifest)
{
	const packages=new Map();
	for(const section of lock.toString().split(/^\[\[package\]\]\s*$/mu).slice(1))
	{
		const prop=k=>section.match(new RegExp('^'+k+' = "([^"]+)"$',"mu"))?.[1], source=prop("source");
		if(!source) continue;
		assert.equal(source,"registry+https://github.com/rust-lang/crates.io-index");
		const name=prop("name"),version=prop("version"),checksum=prop("checksum");
		assert.match(name,/^[a-zA-Z0-9_-]+$/u); assert.match(version,/^[0-9][a-zA-Z0-9.+-]*$/u); validHash(checksum);
		const id=name+"-"+version; assert.ok(!packages.has(id)); packages.set(id,checksum);
	}
	assert.deepEqual(vendor.packages.map(p=>p.directory).sort(),[...packages.keys()].sort());
	for(const p of vendor.packages)
	{
		assert.equal(p.checksum,packages.get(p.directory));
		const bytes=manifest(p.directory); assert.equal(sha256(bytes),p.manifestSha256);
		const stored=JSON.parse(bytes); assert.equal(stored.package,p.checksum);
		assert.ok(p.files>0); assert.equal(Object.keys(stored.files).length,p.files);
		for(const hash of Object.values(stored.files)) validHash(hash);
	}
}
/**
 * Separate reproducible package inputs and runtime outcomes from compiler-produced
 * executable digests. Consumer binaries may embed their temporary source paths.
 *
 * @param row - Original installed Rust caller report, including its source-free rerun.
 * @param fixture - Which public caller ran.
 */
export function rustCallerFacts(row,fixture)
{
	const safety=row.safety; assert.equal(row.profile,"rust");
	for(const f of ["sourceRemovedBeforeInstallation","offlineInstall","compilerFreePath"]) assert.equal(row[f],true);
	assert.ok(Number.isSafeInteger(row.checks) && row.checks>=100); assert.equal(safety.sourceFreeChecks,row.checks);
	assert.equal(safety.faultTests,fixture==="compounds" ? 2 : 1);
	validHash(row.consumerSha256); validHash(safety.executableSha256); validHash(safety.faultSourceSha256);
	assert.equal(safety.rejected.length,rustFixtures[fixture][2]); assert.equal(new Set(safety.rejected.map(n=>n.name)).size,safety.rejected.length);
	for(const n of safety.rejected)
	{
		validHash(n.sourceSha256); assert.ok(n.diagnostics>0);
		assert.match(n.code,/^(?:E\d{4}|overflowing_literals)$/u);
	}
	if(fixture==="structured-callables")
	{
		for(const f of ["sourcesAndArchivesRemovedBeforeExecution","documentedExampleExecuted"]) assert.equal(safety[f],true);
		assert.equal(row.relocatedBeforeInstallation,true); validHash(safety.documentedSourceSha256);
		assert.deepEqual(safety.faults.map(f=>f.shape),["array","list","option","result","tuple","record","variant","alias"]);
		assert.ok(safety.faults.every(f=>f.failures>0 && f.cases>0));
	}
	if(fixture==="compounds")
	{ validHash(safety.malformedSourceSha256); assert.ok(safety.faultChecks>0); }
	const {executableSha256,...outcomes}=safety; void executableSha256;
	return {caller: row.consumerSha256,checks: row.checks,...outcomes};
}

/**
 * Check original and relocated release bytes, including the embedded Rust model.
 *
 * @param folder - Original suite and pass.
 * @param fixture - Public consumer fixture.
 * @param shared - First pass if this is a replay of a byte-identical second archive.
 */
export async function checkRustBuild(folder,fixture,shared)
{
	const [,name,,title]=rustFixtures[fixture];
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const report=JSON.parse(await readFile(join(folder,"report.json"))); assert.equal(report.schemaVersion,1);
	assert.deepEqual(report.reports.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	const rows=[];
	for(const row of report.reports)
	{
		const path=row.path, dir=join(folder,path), handoff=join(dir,"handoff"), archiveDir=shared ? join(shared,path,"handoff") : handoff;
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: archiveDir});
		assert.equal(receipt.packages.length,1); assert.equal(receipt.profiles.length,1); assert.equal(result.archives,1);
		const [pkg]=receipt.packages; assert.deepEqual(row.packages,[pkg]);
		assert.deepEqual([pkg.name,pkg.version,pkg.ecosystem,pkg.target,pkg.role],[name,"1.0.0","cargo","cargo","component"]);
		const [archive]=pkg.artifacts; assert.equal(archive.path,"archives/"+name+"-1.0.0.crate");
		const file=join(archiveDir,archive.path), member=k=>execFileSync("tar",["-xOzf",file,name+"-1.0.0/"+k],{maxBuffer: 12<<20});
		const modelBytes=await readFile(join(dir,"model.json")), model=JSON.parse(modelBytes);
		assert.deepEqual(member("lean-bridge/component/model.json"),modelBytes);
		const inner=member("lean-bridge/package-receipt.json"), embedded=JSON.parse(inner);
		assert.equal(embedded.runtimeIdentity,pkg.runtimeIdentity); assert.deepEqual(embedded.sourceIdentity,model.sourceIdentity);
		assert.equal(sha256(modelBytes),row.modelSha256); assert.equal(hashBindingIr(model.bindingIr),row.bindingIrSha256);
		assert.equal(row.bindingIrSha256,model.bindingIrSha256); assert.equal(embedded.bindingIrSha256,model.bindingIrSha256);
		assert.equal(receipt.profiles[0].bindingIrSha256,row.bindingIrSha256);
		assert.equal(result.receiptSha256,row.receiptSha256); assert.equal(receipt.source.treeSha256,row.sourceTreeSha256);
		assert.equal(model.sourceIdentity.sourceTreeSha256,row.sourceTreeSha256);
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))), reviewed=model.sourceIdentity.reviewedBindingIr;
		assert.deepEqual(cfg.targets.cargo,{name,version: "1.0.0"}); assert.equal(Boolean(reviewed),path==="reviewed-ir");
		if(reviewed)
		{
			assert.match(reviewed.path,/^[a-z-]+\.binding-ir\.json$/u);
			assert.equal(reviewed.sourceSha256,sha256(await readFile(join(dir,reviewed.path))));
		}
		else assert.ok(cfg.exports.length);
		const vendor=JSON.parse(await readFile(join(dir,"vendor.json"))); assert.equal(vendor.archive,"rust-dependencies.tar.gz");
		assert.equal(vendor.sha256,sha256(await readFile(join(dir,vendor.archive))));
		const lock=member("Cargo.lock"); assert.equal(vendor.lockSha256,sha256(lock));
		checkRustVendor(lock,vendor,p=>execFileSync("tar",["-xOzf",join(dir,vendor.archive),"dependencies/"+p+"/.cargo-checksum.json"],{maxBuffer: 1<<20}));
		for(const name of ["num-bigint-0.4.6","sha2-0.10.9"]) assert.ok(vendor.packages.some(p=>p.directory===name));
		rows.push({path,archive,inner: sha256(inner),vendor: vendor.sha256,lock: vendor.lockSha256,runtime: pkg.runtimeIdentity,receipt: result.receiptSha256,model: row.modelSha256,bindingIr: row.bindingIrSha256,sourceTree: row.sourceTreeSha256,facts: rustCallerFacts(row,fixture)});
	}
	return rows;
}

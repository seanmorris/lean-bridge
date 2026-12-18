/** @file Requalify all fresh strict Perl worker-pair applications and retain independently captured installer nondeterminism. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkStockWorkerMatrix,checkStockWorkerRow,stockWorkerCombinations} from "./repaired-cpan-worker-consumers.mjs";
import {checkStockCpanWorkerInventory,compareStockCpanWorkerInventories} from "./stock-cpan-worker-inventory.mjs";
export const cpanWorkerAuditCommit="1a3e755fc189e44cd935b2aeacd087b50d720f05";
export const cpanWorkerAuditSources={
	"scripts/lib/stock-clean-exec.mjs": "7397283f0a4451a9488ca2ef06da57b10bab361015ef6c20ac1856dd650cd52c"
	, "scripts/reinstall-cpan-worker-host.mjs": "ac85545301910e58cfa2474d7ee34c6659d3158fbd76a8efdc2d4cda95ffe671"
	, "scripts/reinstall-cpan-worker-application.mjs": "95593598e034b79fcc1bfd59cf215ad45c706944bb4f1075339f20842b9d8409"
	, "scripts/lib/repaired-perl-tariff-container.mjs": "ecc7492ea0bddfbffc2d71321aeddc57749c83249f84aef93e930bb7b15f8dbe"
};
export const cpanWorkerAuditBaselines={
	"perl-worker-install-control.json": "f0e7bb66cd4ac73705898a8c280eec2c53a9717a6ad058f920104e943cdf0ae9"
	, "perl-worker-installs.json": "0615a166a82de7f3f37f31a270a0db34a74780a61ff9bdcef20969034a70292f"
	, "perl-worker-producer.json": "924f680e5b76f4bb6c7aca9c2f04bd5aaaf37b20989484537ed5521c8de0940c"
};
const read=(name,pin)=>{
	const raw=readFileSync(new URL("../../docs/evidence/"+name,import.meta.url)),value=JSON.parse(raw);assert.equal(sha256(raw),pin);assert.equal(raw.toString(),canonicalJson(value));return value;
};
const stable=row=>{
	const {files,...rest}=row;assert.match(files,/^[a-f0-9]{64}$/u);return rest;
};
/**
 * Check every complete public/probe result, archive, resolver, ABI, load order, placement and native trace.
 * Directory snapshots remain exact within each installation; different installer prefixes are not archive identities.
 *
 * @param audit - All 32 genuine fresh applications, their actual guard sources and two separate complete metadata captures.
 */
export function checkStockCpanWorkerProcessAudit(audit)
{
	assert.deepEqual(Object.keys(audit).sort(),["baselines","diagnostics","records","schemaVersion","scope","sourceBytes","sourceCommit","sources"]);
	assert.deepEqual([audit.schemaVersion,audit.scope,audit.sourceCommit,audit.sources,audit.baselines],[1,"strict-stock-cpan-worker-runtime-replays",cpanWorkerAuditCommit,cpanWorkerAuditSources,cpanWorkerAuditBaselines]);
	assert.deepEqual(Object.keys(audit.sourceBytes).sort(),Object.keys(cpanWorkerAuditSources).sort());for(const [path,pin]of Object.entries(cpanWorkerAuditSources))assert.equal(sha256(audit.sourceBytes[path]),pin,path);
	assert.deepEqual(Object.keys(audit.records).sort(),["control","repair"]);const original=read("candidate-226b7fe8/perl-workers.json","9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e"),repaired=read("package-repair-f3376a0/perl-worker-producer.json",cpanWorkerAuditBaselines["perl-worker-producer.json"]);
	for(const mode of ["control","repair"])
	{
		const name=mode==="control"?"perl-worker-install-control.json":"perl-worker-installs.json",before=read("package-repair-f3376a0/"+name,cpanWorkerAuditBaselines[name]),rows=audit.records[mode];checkStockWorkerMatrix(mode==="control"?original:repaired,rows);assert.equal(rows.length,before.rows.length);
		for(const [i,row]of rows.entries())assert.deepEqual(stable(row),stable(before.rows[i]));
	}
	assert.deepEqual(Object.keys(audit.diagnostics).sort(),["differences","repeats"]);assert.equal(audit.diagnostics.repeats.length,2);for(const row of audit.diagnostics.repeats)
	{
		const {inventory,...stock}=row;checkStockWorkerRow(original,stock,...stockWorkerCombinations[0]);assert.deepEqual(stable(stock),stable(audit.records.control[0]));checkStockCpanWorkerInventory(inventory,stock.files);
		const selected=[...Object.entries(stock.cold.modules),...Object.entries(stock.traces).map(([module,trace])=>["auto/"+module.replaceAll("::","/")+"/"+module.split("::").at(-1)+".so",trace.xs])];for(const [suffix,wanted]of selected)
		{const candidates=["lib/perl5/"+suffix,"lib/perl5/"+stock.interpreter.identity.archname+"/"+suffix],matches=candidates.filter(path=>Object.hasOwn(inventory.files,path));assert.equal(matches.length,1,suffix);assert.equal(inventory.files[matches[0]].sha256,wanted,"inventory must bind the actual selected module or native XS: "+suffix);}
	}
	assert.deepEqual(audit.diagnostics.differences,compareStockCpanWorkerInventories(...audit.diagnostics.repeats.map(r=>r.inventory)));assert.ok(audit.diagnostics.differences.length>0);return audit;
}

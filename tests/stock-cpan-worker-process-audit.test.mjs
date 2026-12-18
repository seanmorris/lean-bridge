/** @file Retain all guarded Perl worker-pair applications; reject changed public, package, provider, source or metadata evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkStockCpanWorkerProcessAudit} from "../scripts/lib/stock-cpan-worker-process-audit.mjs";
const accepted=JSON.parse(readFileSync(new URL("../docs/evidence/package-repair-f3376a0/perl-worker-process-audit.json",import.meta.url)));
test("all32 fresh strict Perl worker-pair installs retain the full original/repaired public contracts",()=>checkStockCpanWorkerProcessAudit(accepted));
test("missing ABIs, XS delivery modes, placements, providers, sources and altered native or public results reject",()=>{
	for(const damage of [
		r=>{r.records.control.pop();}
		, r=>{r.records.repair[0].mode="build-xs";}
		, r=>{r.records.repair[0].relocated={};}
		, r=>{r.records.repair[0].cold.result.public="invented success";}
		, r=>{r.records.repair[0].traces["LeanBridge::Runtime"].archive="0".repeat(64);}
		, r=>{r.sourceBytes["scripts/lib/stock-clean-exec.mjs"]+="\n";}
		, r=>{r.diagnostics.repeats.pop();}
		, r=>{r.diagnostics.repeats[0].inventory.metadata={};}
		, r=>{r.diagnostics.differences=[];}
	]) {
		const bad=structuredClone(accepted);damage(bad);assert.throws(()=>checkStockCpanWorkerProcessAudit(bad));
	}
});

/** @file Admit only genuine standalone Gauge host-object fields, preserving peer, raw errors and installed provider evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedStockGaugeFieldCases} from "../scripts/lib/stock-zend-gauge-keys.mjs";
import {checkStockGauge} from "../scripts/lib/stock-zend-gauge-evidence.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/zend-gauge-installs.json",import.meta.url));
test("all four genuine author/product applications qualify precisely two fields after 32 public contexts and their raw traces pass",async()=>{
	const keys=await installedStockGaugeFieldCases(raw,new Set());assert.deepEqual(keys,["php-wasm/host-object/ordinary-source/field","php-wasm/host-object/reviewed-ir/field"]);await assert.rejects(installedStockGaugeFieldCases(raw,new Set(keys)));const r=JSON.parse(raw);let contexts=0;for(const mode of ["control","repair"])for(const a of Object.values(r[mode].authors))
	{contexts+=a.trace.events.length;assert.equal(a.trace.events.length,8);assert.equal(a.execution.stock.placements.installed.runs.length,4);assert.equal(a.execution.stock.placements.relocated.runs.length,4);}assert.equal(contexts,32);
});
for(const mode of ["control","repair"])
{
	for(const [name,edit]of Object.entries({
		"another compiled source stage": v=>v.stage="0".repeat(64)
		, "unrelated hosted provenance": v=>v.provenance.hosted.job=1
		, "an absent reviewed application": v=>delete v.authors.reviewed
		, "a detached original caller identity": v=>v.authors.ordinary.execution.compiler="0".repeat(64)
		, "a detached peer compiler": v=>v.authors.reviewed.peerCompiler="0".repeat(64)
		, "an absent actual peer": v=>delete v.authors.ordinary.execution.stock.npm.packages["@example/php-sidekick"]
		, "manually requested shared runtime": v=>v.authors.ordinary.execution.stock.npm.direct["@lean-bridge/runtime"]="1.0.0"
		, "a substituted interpreter": v=>v.authors.reviewed.execution.stock.npm.packages["php-wasm"].archive="0".repeat(64)
		, "lost physical relocation": v=>v.authors.ordinary.execution.stock.relocated="0".repeat(64)
		, "successful PHP with actual outer process stderr": v=>v.authors.ordinary.trace.events[0].stderr="warning that cannot be ignored"
		, "successful-looking stdout with nonzero outer exit": v=>v.authors.ordinary.trace.events[0].exit=1
		, "invalid raw outer process stdout": v=>v.authors.reviewed.trace.events[0].stdout="not a JSON terminal result"
		, "missing raw browser observation": v=>v.authors.reviewed.trace.events.pop()
		, "another raw candidate": v=>v.authors.ordinary.trace.candidate="0".repeat(64)
		, "a changed raw browser error channel": v=>v.authors.reviewed.trace.events[1].diagnostics.push("pageerror: ignored")
		, "lost actual peer wasm providers": v=>v.authors.ordinary.execution.stock.placements.installed.browser[0].requests=v.authors.ordinary.execution.stock.placements.installed.browser[0].requests.filter(r=>!r.path.startsWith("node_modules/@example/php-sidekick/"))
	}))test(mode+" rejects "+name,async()=>{const r=JSON.parse(raw);edit(r[mode]);await assert.rejects(checkStockGauge(r));});
}
test("rewriting canonical raw installed evidence prevents matrix credit",async()=>{
	const r=JSON.parse(raw);r.repair.authors.ordinary.execution.stock.node="0".repeat(64);await assert.rejects(installedStockGaugeFieldCases(Buffer.from(canonicalJson(r)),new Set()));
});

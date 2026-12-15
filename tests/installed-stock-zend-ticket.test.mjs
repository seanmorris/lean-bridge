/** @file Accept actual complete installed resource callbacks without inferring other hosts, authors, callbacks or record types. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installedStockZendTicketCases} from "../scripts/lib/stock-zend-ticket-keys.mjs";
import {checkStockTicketTrace} from "../scripts/lib/stock-zend-ticket-trace.mjs";
import {checkStockTicket} from "../scripts/lib/stock-zend-ticket-evidence.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/zend-ticket-installs.json",import.meta.url));
test("both complete original/repaired authors qualify exactly four resource callback positions after all 128 public contexts pass",()=>{
	const keys=installedStockZendTicketCases(raw,new Set());assert.deepEqual(keys,["php-wasm/resource/ordinary-source/callback-parameter","php-wasm/resource/ordinary-source/callback-result","php-wasm/resource/reviewed-ir/callback-parameter","php-wasm/resource/reviewed-ir/callback-result"]);assert.throws(()=>installedStockZendTicketCases(raw,new Set(keys)));let contexts=0;for(const mode of ["control","repair"])for(const row of Object.values(JSON.parse(raw)[mode].routes))for(const placement of Object.values(row.execution.stock.placements))contexts+=placement.runs.length;assert.equal(contexts,128);
});
for(const mode of ["control","repair"])
{
	for(const [name,edit]of Object.entries({
		"another full compiler stage": p=>p.stage="0".repeat(64)
		, "an unrelated hosted producer": p=>p.provenance.hosted.job=1
		, "a different original reference": p=>p.reference="0".repeat(64)
		, "an absent reviewed author": p=>delete p.routes.reviewed
		, "a detached compiler/caller identity": p=>p.routes.ordinary.execution.compiler="0".repeat(64)
		, "a missing strict browser mode": p=>p.routes.reviewed.execution.stock.placements.installed.runs.pop()
		, "a skipped physical relocation": p=>delete p.routes.ordinary.execution.stock.placements.relocated
		, "a changed relocated result": p=>p.routes.ordinary.execution.stock.relocated="0".repeat(64)
		, "a manually requested runtime": p=>p.routes.ordinary.execution.stock.npm.direct["@lean-bridge/php-wasm-copied-runtime"]="1.0.0"
		, "a manually requested interpreter peer": p=>p.routes.ordinary.execution.stock.npm.direct["php-wasm"]="0.1.0"
		, "changed installed component files": p=>p.routes.ordinary.execution.stock.npm.packages["@example/tariff-quotes"].files="0".repeat(64)
		, "changed genuine interpreter files": p=>p.routes.ordinary.execution.stock.npm.packages["php-wasm"].files="0".repeat(64)
		, "a rewritten original caller": p=>p.routes.reviewed.execution.stock.programs["consumer.php"]="0".repeat(64)
		, "a rewritten original driver": p=>p.routes.reviewed.execution.stock.programs["installed.mjs"]="0".repeat(64)
		, "a replacement Node frontend": p=>p.routes.reviewed.execution.stock.programs["installed-node.mjs"]="0".repeat(64)
		, "successful-looking output with browser errors": p=>p.routes.reviewed.execution.stock.placements.installed.browser[0].diagnostics.push("pageerror: ignored failure")
		, "missing actually served wasm libraries": p=>p.routes.ordinary.execution.stock.placements.installed.browser[0].requests=p.routes.ordinary.execution.stock.placements.installed.browser[0].requests.filter(r=>!r.path.endsWith(".so"))
	}))test(mode+" rejects "+name,()=>{const r=JSON.parse(raw);edit(r[mode]);assert.throws(()=>checkStockTicket(r));});
}
test("rewriting the raw installed evidence prevents credit even if its JSON remains canonical",()=>{
	const r=JSON.parse(raw);r.repair.routes.ordinary.execution.stock.node="0".repeat(64);assert.throws(()=>installedStockZendTicketCases(Buffer.from(canonicalJson(r)),new Set()));
});

for(const mode of ["control","repair"])
{
	for(const [name,edit]of Object.entries({
		"an absent raw event": t=>t.events.pop()
		, "outer stderr despite successful output": t=>t.events[0].stderr="unexpected native warning"
		, "a failed outer exit": t=>t.events[0].exit=7
		, "a detached candidate": t=>t.candidate="0".repeat(64)
		, "a nonterminal outer observation": t=>delete t.events[0].exit
		, "a failed PHP callback after good-looking output": t=>{const observed=JSON.parse(t.events[0].stdout);observed[1][2]="0";t.events[0].stdout=JSON.stringify(observed)+"\n";}
		, "a browser warning with correct PHP output": t=>t.events[1].diagnostics.push("warning: unexpected runtime diagnostic")
		, "a substituted relocation context": t=>t.events[16].placement="installed"
	}))test(mode+" raw trace rejects "+name,()=>{
		const r=JSON.parse(raw),e=r[mode].routes.ordinary.execution;edit(e.trace);assert.throws(()=>checkStockTicketTrace(e.stock,e.trace));
	});
	test(mode+" rejects an extra installed adapter even after self-consistently updating the deployment digests",()=>{
		const r=JSON.parse(raw),stock=r[mode].routes.ordinary.execution.stock;stock.files["adapter.php"]={bytes: 10,sha256: "0".repeat(64)};const digest=sha256(canonicalJson(stock.files));for(const p of Object.values(stock.placements))p.deployment=digest;stock.relocated=sha256(canonicalJson(stock.placements.relocated));assert.throws(()=>checkStockTicket(r));
	});
}

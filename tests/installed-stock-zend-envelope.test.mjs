/** @file Accept actual complete installed recursive fields without inferring other hosts, authors, callbacks or record types. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedStockZendEnvelopeCases} from "../scripts/lib/stock-zend-envelope-keys.mjs";
import {checkStockEnvelope} from "../scripts/lib/stock-zend-envelope-evidence.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/zend-envelope-installs.json",import.meta.url));
test("both complete original/repaired authors qualify exactly two recursive field positions after all 128 public contexts pass",()=>{
	const keys=installedStockZendEnvelopeCases(raw,new Set());assert.deepEqual(keys,["php-wasm/recursive/ordinary-source/field","php-wasm/recursive/reviewed-ir/field"]);assert.throws(()=>installedStockZendEnvelopeCases(raw,new Set(keys)));let contexts=0;for(const mode of ["control","repair"])for(const row of Object.values(JSON.parse(raw)[mode].routes))for(const placement of Object.values(row.execution.stock.placements))contexts+=placement.runs.length;assert.equal(contexts,128);
});
for(const mode of ["control","repair"])
{
	for(const [name,edit]of Object.entries({
		"another full compiler stage": p=>p.stage="0".repeat(64)
		, "an unrelated hosted producer": p=>p.provenance.hosted.job=1
		, "a different original reference": p=>p.reference="0".repeat(64)
		, "an absent reviewed author": p=>delete p.routes["reviewed-ir"]
		, "a detached compiler/caller identity": p=>p.routes["ordinary-source"].execution.compiler="0".repeat(64)
		, "a missing strict browser mode": p=>p.routes["reviewed-ir"].execution.stock.placements.installed.runs.pop()
		, "a skipped physical relocation": p=>delete p.routes["ordinary-source"].execution.stock.placements.relocated
		, "a changed relocated result": p=>p.routes["ordinary-source"].execution.stock.relocated="0".repeat(64)
		, "a manually requested runtime": p=>p.routes["ordinary-source"].execution.stock.npm.direct["@lean-bridge/php-wasm-copied-runtime"]="1.0.0"
		, "a manually requested interpreter peer": p=>p.routes["ordinary-source"].execution.stock.npm.direct["php-wasm"]="0.1.0"
		, "changed installed component files": p=>p.routes["ordinary-source"].execution.stock.npm.packages["@lean-bridge-test/recursive-php-wasm"].files="0".repeat(64)
		, "changed genuine interpreter files": p=>p.routes["ordinary-source"].execution.stock.npm.packages["php-wasm"].files="0".repeat(64)
		, "a rewritten original caller": p=>p.routes["reviewed-ir"].execution.stock.programs["consumer.php"]="0".repeat(64)
		, "a rewritten original driver": p=>p.routes["reviewed-ir"].execution.stock.programs["installed.mjs"]="0".repeat(64)
		, "a replacement Node frontend": p=>p.routes["reviewed-ir"].execution.stock.programs["installed-node.mjs"]="0".repeat(64)
		, "successful-looking output with browser errors": p=>p.routes["reviewed-ir"].execution.stock.placements.installed.browser[0].diagnostics.push("pageerror: ignored failure")
		, "missing actually served wasm libraries": p=>p.routes["ordinary-source"].execution.stock.placements.installed.browser[0].requests=p.routes["ordinary-source"].execution.stock.placements.installed.browser[0].requests.filter(r=>!r.path.endsWith(".so"))
	}))test(mode+" rejects "+name,()=>{const r=JSON.parse(raw);edit(r[mode]);assert.throws(()=>checkStockEnvelope(r));});
}
test("rewriting the raw installed evidence prevents credit even if its JSON remains canonical",()=>{
	const r=JSON.parse(raw);r.repair.routes["ordinary-source"].execution.stock.node="0".repeat(64);assert.throws(()=>installedStockZendEnvelopeCases(Buffer.from(canonicalJson(r)),new Set()));
});

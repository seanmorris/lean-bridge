/** @file Require real complete scalar Subtype installs without conflating direct constructors and projected results with callbacks or other record fields. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {installedStockScalarSubtypeCases} from "../scripts/lib/stock-zend-subtype-keys.mjs";
import {checkStockScalarSubtype} from "../scripts/lib/stock-zend-subtype-evidence.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/zend-subtype-installs.json",import.meta.url));
test("both actual complete original/repaired authors qualify exactly four direct parameter/result positions",()=>{
	const keys=installedStockScalarSubtypeCases(raw,new Set());assert.deepEqual(keys,["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","result"].map(position=>["php-wasm","subtype",route,position].join("/"))));assert.equal(new Set(keys).size,4);assert.throws(()=>installedStockScalarSubtypeCases(raw,new Set(keys)));const r=JSON.parse(raw);for(const mode of ["control","repair"])for(const row of Object.values(r[mode].routes))for(const name of ["original","boundary"])assert.equal(row.execution.stock.installed[name].executions.length,12);
});
for(const mode of ["control","repair"])
{
	for(const [name,edit]of Object.entries({
		"another compiler stage": p=>p.stage="0".repeat(64)
		, "unrelated hosted producer": p=>p.provenance.hosted.job=1
		, "another independent review": p=>p.reference="0".repeat(64)
		, "missing author": p=>delete p.routes["reviewed-ir"]
		, "another full compiler record": p=>p.routes["ordinary-source"].compiler="0".repeat(64)
		, "stale caller/compiler binding": p=>p.routes["reviewed-ir"].execution.compiler="0".repeat(64)
		, "wrong constructor boundary": p=>p.routes["ordinary-source"].execution.stock.installed.boundary.executions[0].observation.output="subtype-ok:2024\n"
		, "missing browser context": p=>p.routes["reviewed-ir"].execution.stock.installed.original.executions.pop()
		, "manual shared runtime": p=>{const n=p.routes["ordinary-source"].execution.stock.npm;n.direct[Object.keys(n.packages).find(n=>n.includes("runtime"))]="1.0.0";}
		, "wrong relocation": p=>p.routes["ordinary-source"].execution.stock.relocated="0".repeat(64)
		, "wrong public program": p=>p.routes["reviewed-ir"].execution.stock.installed.original.program="0".repeat(64)
		, "lost lazy load checks": p=>p.routes["ordinary-source"].execution.stock.installed.boundary.phases="0".repeat(64)
	}))test(mode+" rejects "+name,()=>{const r=JSON.parse(raw);edit(r[mode]);assert.throws(()=>checkStockScalarSubtype(r));});
}
test("rewriting an installed raw record prevents matrix credit even if the rewritten JSON is canonical",()=>{const r=JSON.parse(raw);r.repair.routes["ordinary-source"].execution.stock.node="0".repeat(64);assert.throws(()=>installedStockScalarSubtypeCases(Buffer.from(canonicalJson(r)),new Set()));});

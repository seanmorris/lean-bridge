/** @file Preserve full actual scalar Subtype compiler records and independently reject wrong constructors, projections, source, snapshots and package metadata. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {scalarSubtypeCompilerPacket,scalarSubtypeEvidenceInputs,checkScalarSubtypeCompiler} from "../scripts/lib/stock-zend-subtype-evidence.mjs";
import {scalarSubtypeHistory,scalarSubtypeRoutes} from "../scripts/lib/stock-zend-subtype-origin.mjs";
import {checkZendSubtypeBuild} from "../scripts/lib/repaired-zend-subtype-build.mjs";
import {checkStockZendExecutions,checkStockZendInstallationResult} from "../scripts/lib/stock-zend-signature-results.mjs";
const packet=scalarSubtypeCompilerPacket(),inputs=scalarSubtypeEvidenceInputs(packet.control),history=scalarSubtypeHistory();
test("both complete compiler generations reproduce all twelve scalar exports and both actual cold builds with eight disjoint repaired roots",()=>{
	const roots=new Set();for(const mode of ["control","repair"])for(const route of scalarSubtypeRoutes)checkScalarSubtypeCompiler(packet[mode].records[route],mode,route,inputs,history.routes[route],roots);assert.equal(roots.size,8);
});
for(const route of scalarSubtypeRoutes)
{
	const original=packet.repair.records[route].builds[0];for(const [name,edit]of Object.entries({
		"enabled cache": v=>v.capture.cache.policy="read-write"
		, "different real snapshot": v=>v.capture.snapshot="0".repeat(64)
		, "another native target": v=>v.capture.targets=["php"]
		, "missing original module": v=>v.data.configuration.modules=[]
		, "different metadata": v=>v.data.metadata.schemaVersion=999
		, "wrong library bytes": v=>v.data.inventory.files[v.data.component.library].sha256="0".repeat(64)
		, "wrong runtime width": v=>v.data.runtime.pointerBits=64
		, "missing public API archive": v=>v.data.receipt.packages=v.data.receipt.packages.filter(p=>p.role!=="api")
		, "different original generated Lean source": v=>v.data.model.sourceIdentity.modules.find(m=>m.module==="Subtypes").source.sha256="0".repeat(64)
		, "substituted input constructor": v=>v.data.model.exports.find(e=>e.name==="Subtypes.half").refinements.parameters[0].constructor="Subtypes.normalizedEven"
		, "revalidated projected result": v=>v.data.model.exports.find(e=>e.name==="Subtypes.pad").refinements.result.constructor="Subtypes.checkedEven"
	}))test(route+" rejects "+name,()=>{const v=structuredClone(original);edit(v);assert.throws(()=>checkZendSubtypeBuild(v.capture,v.data,inputs,new Set()));});
	test(route+" rejects reuse of either actual private compiler root",()=>{for(const name of ["author","output"])assert.throws(()=>checkZendSubtypeBuild(original.capture,original.data,inputs,new Set([original.capture[name]])));});
	for(const which of ["original","boundary"])test(route+" retains exact unchanged scalar behavior in all twelve contexts for "+which,()=>{const rows=history.routes[route].trials.first.clients["php-wasm"].rows.find(r=>r.id===which);checkStockZendExecutions("direct-subtype",which,rows.executions);const changed=structuredClone(rows.executions);changed.pop();assert.throws(()=>checkStockZendExecutions("direct-subtype",which,changed));});
}
for(const [author,route,pin]of [["ordinary","ordinary-source","b3031cf2aefd424882cb5c3cdae6c5a1e747708f794d0fbbd053961b8bc1b62f"],["reviewed","reviewed-ir","f1b1fe04948d9470f83796226b0a8a0ff59552274c0dc0349a80825ec43e1e68"]])
{
	const raw=readFileSync(new URL("./fixtures/repaired-zend-subtype/stock-controls/"+author+"-control.json",import.meta.url)),r=JSON.parse(raw),row=packet.control.records[route],specimen={release: row.trials.first.release,expectations: row.expectations};test(author+" stock control passes both unchanged programs in twelve contexts at both physical placements without qualifying the repaired compiler",()=>{assert.equal(sha256(raw),pin);assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.compiler,sha256(canonicalJson(row)));checkStockZendInstallationResult("direct-subtype",r.stock,row.packages.zend,specimen);});for(const [name,edit]of Object.entries({
		"manually requested runtime": v=>v.npm.direct[row.packages.zend.coordinates.runtime.name]="1.0.0"
		, "missing browser context": v=>v.installed.boundary.executions.pop()
		, "wrong constructor refusal": v=>v.installed.boundary.executions[0].observation.output="subtype-ok:2024\n"
		, "missing relocation": v=>v.relocated="0".repeat(64)
		, "another public program": v=>v.installed.original.program=v.installed.boundary.program
		, "lost lazy load phases": v=>v.installed.original.phases="0".repeat(64)
	}))test(author+" stock control rejects "+name,()=>{const v=structuredClone(r.stock);edit(v);assert.throws(()=>checkStockZendInstallationResult("direct-subtype",v,row.packages.zend,specimen));});
}

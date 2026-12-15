/** @file Validate complete genuine owned Ticket compiler captures and reject narrowed models, wrong native libraries, caches and reused build roots. */
import assert from "node:assert/strict";
import test from "node:test";
import {stockTicketCompilerPacket,stockTicketEvidenceInputs,checkStockTicketCompiler} from "../scripts/lib/stock-zend-ticket-evidence.mjs";
import {stockTicketRoutes} from "../scripts/lib/stock-zend-ticket-origin.mjs";
import {checkZendTicketBuild} from "../scripts/lib/repaired-zend-ticket-build.mjs";
import {stockTicketContexts,stockTicketOutput,checkStockTicketRuns} from "../scripts/lib/stock-zend-ticket-results.mjs";
const packet=stockTicketCompilerPacket(),inputs=stockTicketEvidenceInputs();
test("all four complete original/repaired authors retain all ten exports and eight genuine disjoint repaired roots",()=>{
	const roots=new Set();for(const mode of ["control","repair"])for(const route of stockTicketRoutes)checkStockTicketCompiler(packet[mode].records[route],mode,route,inputs,roots);assert.equal(roots.size,8);
});
for(const route of stockTicketRoutes)
{
	const original=packet.repair.records[route].builds[0];for(const [name,edit]of Object.entries({
		"enabled build cache": v=>v.capture.cache.policy="read-write"
		, "another actual Lake snapshot": v=>v.capture.snapshot="0".repeat(64)
		, "a native instead of wasm32 target": v=>v.capture.targets=["php"]
		, "a narrowed selected API": v=>v.data.model.exports.pop()
		, "a mismatched native ticket symbol": v=>v.data.model.exports.find(e=>e.name==="Owned.exchangeTicket").symbol="another_lean"
		, "an unrelated resource callback parameter": v=>v.data.model.bindingIr.declarations.find(e=>e.id==="lean:Owned.exchangeTicket").parameters=[]
		, "a rewritten original generated source": v=>v.data.model.sourceIdentity.modules.find(m=>m.module==="Owned").source.sha256="0".repeat(64)
		, "a different full source configuration": v=>v.data.configuration.modules=[]
		, "a 64-bit shared runtime": v=>v.data.runtime.pointerBits=64
		, "changed native metadata": v=>v.data.metadata.schemaVersion=999
		, "changed actual wasm library bytes": v=>v.data.inventory.files[v.data.component.library].sha256="0".repeat(64)
		, "an absent Composer API archive": v=>v.data.receipt.packages=v.data.receipt.packages.filter(p=>p.role!=="api")
	}))test(route+" rejects "+name,()=>{const v=structuredClone(original);edit(v);assert.throws(()=>checkZendTicketBuild(v.capture,v.data,inputs,new Set()));});
	for(const key of ["author","output"])test(route+" rejects reuse of a real "+key+" directory",()=>assert.throws(()=>checkZendTicketBuild(original.capture,original.data,inputs,new Set([original.capture[key]]))));
	test(route+" historical compiler evidence contains actual models but no invented old compiler return or cache fields",()=>{
		const row=packet.control.records[route];assert.equal(row.original.compiled.length,2);assert.equal(row.original.observations.length,2);for(const key of ["builds","capture","returned","cache"])assert.equal(row[key],undefined);for(const c of row.original.compiled)assert.equal(c.model.exports.length,10);
	});
}
test("all sixteen explicit original contexts are required, rather than the twelve scalar contexts",()=>{
	const contexts=stockTicketContexts(),runs=contexts.map(c=>({...c,observed: stockTicketOutput}));assert.equal(contexts.length,16);assert.equal(new Set(contexts.map(c=>JSON.stringify(c))).size,16);checkStockTicketRuns(runs);for(let i=0;i<runs.length;i++)assert.throws(()=>checkStockTicketRuns(runs.filter((_,at)=>at!==i)));const wrong=structuredClone(runs);wrong[0].observed="almost passed";assert.throws(()=>checkStockTicketRuns(wrong));assert.throws(()=>checkStockTicketRuns([...runs,runs[0]]));
});

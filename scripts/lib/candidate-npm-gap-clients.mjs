/** @file Separate downstream caller source identities and the expected observable behavior of each public contract. */
import assert from "node:assert/strict";
const old="tests/fixtures/",local=old+"candidate-npm-gap-clients/",browser=old+"javascript-host-record/",thread=old+"javascript-threaded-host/";
export const cursorPressureFiles={"calls.mjs": local+"cursor-pressure.mjs","calls.d.mts": local+"cursor-pressure.d.mts","typed.mts": local+"cursor-pressure-typed.mts","page.mjs": local+"workshop-page.mjs","worker.mjs": local+"workshop-worker.mjs"};
/**
 * Expected observable state after canceling one iterator and draining another.
 *
 * @param alternate - React and worker use a different starting value.
 */
export const cursorPressureResult=alternate=>({level: alternate?17:13,busy: true,reason: "operation-cancelled",returned: "stopped",delivered: 1,writes: [1,1]});
/**
 * Locate each downstream source, keeping the candidate's original client separate from the verifier.
 *
 * @param module - Authored project to exercise.
 */
export const gapClientFiles=module=>{
	assert.ok(["Pulls","Gauge","Workshop"].includes(module));
	const stem=module.toLowerCase(),async=module==="Workshop";
	return {"calls.mjs": local+stem+"-calls.mjs","typed.mts": async?thread+"installed-delivery.mts":local+stem+"-typed.mts","page.mjs": async?local+"workshop-page.mjs":browser+"page.mjs","worker.mjs": async?local+"workshop-worker.mjs":browser+"worker.mjs",...async?{"terminal-delivery.mts": thread+"terminal-delivery.mts"}:{"calls.d.mts": local+"calls.d.mts","original.mjs": module==="Gauge"?browser+"calls.mjs":old+"javascript-immediate/calls.mjs"},...module==="Gauge"?{"original-typed.mts": browser+"typed.mts"}:{}};
};
const finalMeter={level: 0,writes: 1,reads: 1},cleanup={phase: "step",beforeReturn: finalMeter,exhausted: true,afterReturns: finalMeter};
/**
 * Match original and case-specific JS observations, including early exits and post-failure recovery.
 *
 * @param module - Installed project.
 * @param alternate - Use the React/worker branch rather than the plain page or Node branch.
 */
export const gapResult=(module,alternate)=>{
	if(module==="Pulls") return {baseline: {pulls: 13,closes: 7},items: alternate?[0,1]:[0],cost: alternate?302:202};
	if(module==="Gauge") return {baseline: {copy: true,originalError: true,partialResultRejected: true,peerLevel: 24,peerFirst: alternate},rejected: ["lookalike","wrong-class"],recovered: alternate?18:6};
	assert.equal(module,"Workshop");return {level: alternate?17:13,early: true,exhausted: true,recovered: true,drained: true,cleanup};
};
/**
 * Expected results from real emitted TypeScript, including the original staged cursor failure.
 *
 * @param module - Installed project.
 */
export const gapTyped=module=>{
	if(module==="Pulls") return {seen: [0,1],phases: ["open","pull λ"],observed: gapResult(module,false)};
	if(module==="Gauge") return {typedLevel: 11,observed: gapResult(module,false)};
	assert.equal(module,"Workshop");return {value: 7,yielded: 1,readsAtExhaustion: 1,canceled: true,drained: true,nested: ["outer","inner-error","caught-original","inner-success","resumed"],terminal: {reason: "operation-cancelled",visits: 1,successes: 0,failures: 1,state: "closed",drained: true},cleanup};
};
/**
 * Require separate results before and after relocation and all three real browser contexts per engine.
 *
 * @param module - Project under test.
 * @param row - Installed consumer observations for one author.
 * @param facts - Verified archive bytes for that same author.
 * @param peer - Independent Gauge peer, if applicable.
 * @param nodeOnly - Accept only the local replay shape, without any browser evidence.
 */
export function checkGapRow(module,row,facts,peer,nodeOnly)
{
	assert.deepEqual([row.route,row.receipt],[facts.route,facts.receipt]);assert.equal(Boolean(peer),module==="Gauge");
	const expected={js: gapResult(module,false),typed: gapTyped(module)};assert.deepEqual([row.before,row.after],[expected,expected]);
	assert.deepEqual(Object.keys(row.sources).sort(),Object.keys(gapClientFiles(module)).sort());
	for(const h of [...Object.values(row.sources),row.compiler,row.driver,row.emitted]) assert.match(h,/^[0-9a-f]{64}$/u);
	assert.notEqual(row.emitted,row.sources["typed.mts"]);assert.match(row.tsc,/^\d+\.\d+\.\d+$/u);
	if(nodeOnly)
	{assert.ok(!Object.hasOwn(row,"engines") && !Object.hasOwn(row,"wasm"));return;}
	assert.deepEqual(row.wasm,[...new Set([facts.main,facts.side,...peer?[peer.side,peer.broker]:[]])].sort());
	assert.deepEqual(Object.keys(row.engines).sort(),["chromium","firefox","webkit"]);
	for(const b of Object.values(row.engines))
	{assert.match(b.version,/^\d+(?:\.\d+)+$/u);assert.deepEqual(b.observations,{page: gapResult(module,false),react: gapResult(module,true),worker: gapResult(module,true)});}
}

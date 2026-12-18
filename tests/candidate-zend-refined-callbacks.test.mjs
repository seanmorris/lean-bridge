/** @file Check PHP-Wasm callback refinements in both parameter and result positions. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {callbackFinPhpWasmReview} from "./helpers/callback-fin-php-wasm-fixture.mjs";
import {checkZendCallbackDeclarations,zendRefinedCallbackSites} from "../scripts/lib/candidate-zend-refined-callbacks.mjs";
import {checkZendCallbackRun,zendCallbackBoundary,zendCallbackExpected} from "../scripts/lib/candidate-zend-callback-clients.mjs";
/**
 * Build the callback model used to test directional refinements.
 */
function model()
{
	const ir=callbackFinPhpWasmReview(),decls=ir.declarations;
	const exports=decls.map(d=>({bindingId: d.id,symbol: d.id.split(".")[1],parameters: d.parameters.map(p=>p.type),result: d.result.type}));
	const callbacks=ir.types.filter(t=>t.kind==="callback").map(t=>({
		id: t.id
		, parameters: t.callable.parameters.map(p=>p.type)
		, result: t.callable.result.type
		, refinements: structuredClone(t.source.extensions["lean-lang.org/refinements"])}));
	return {
		bindingIr: ir
		, copiedGraph: {exports,callbacks}
		, profile: "php-wasm-copied-v1"
		, pointerBits: 32
		, exports: exports.map(e=>({bindingId: e.bindingId,name: e.bindingId.slice(5),symbol: e.symbol+"_lean"}))};
}
test("Fin evidence identifies distinct host and returned-closure slots in both directions",()=>{
	const m=model(),sites=zendRefinedCallbackSites("fin",m);
	assert.deepEqual(sites.map(s=>[s.direction,s.position,s.declaration.split(".")[1],s.refinement.bound]),[
		["closure","callback-parameter","scaler","10"]
		, ["host","callback-parameter","visit","5"]
		, ["closure","callback-result","counter","10"]
		, ["host","callback-result","three","3"]]);
	const s=sites[3],find=m=>m.copiedGraph.callbacks.find(c=>c.id===s.callback),fn=m=>m.copiedGraph.exports.find(e=>e.bindingId===s.declaration);
	for(const change of [
		m=>find(m).refinements.result.bound="5"
		, m=>find(m).result={kind: "primitive",name: "uint32"}
		, m=>fn(m).parameters[0]={kind: "named",id: sites[1].callback}
		, m=>m.copiedGraph.callbacks.push(structuredClone(find(m)))
		, m=>m.exports.find(e=>e.bindingId===s.declaration).symbol="other_lean"
		, m=>m.pointerBits=64
		, m=>m.profile="native-library-v1"]){
		const bad=model();change(bad);assert.throws(()=>zendRefinedCallbackSites("fin",bad));
		}
});
for(const suite of ["fin","subtype"])
{
	const raw=readFileSync(new URL("./fixtures/php-wasm-callback-entry/callback-"+suite+".php",import.meta.url),"utf8");
	test(suite+" boundary caller covers each named probe exactly once",()=>{
		const php=zendCallbackBoundary(suite,raw).toString();
		const expected=zendCallbackExpected(suite,"boundary").probes;
		assert.equal(expected.length,suite==="fin"?12:10);
		assert.equal(expected.filter(x=>x.outcome==="refused").length,4);
		assert.deepEqual(JSON.parse(php.match(/foreach \((\[[^\n]+?\]) as \$control\)/u)[1]),expected.map(x=>x.control));
		assert.throws(()=>zendCallbackBoundary(suite,raw.replace("case 'closure-input':","case 'closure-result':")));
	});
	test(suite+" installed checks reject missing realms, wrong boundaries, and premature lazy loads",()=>{
		const make=id=>({
			component: {library: "lib/component.so"},runtime: {library: "lib/runtime.so"}
		, executions:
			["node/composer","node/embedded","chromium/bundled"].flatMap(pair=>["lazy","startup"].flatMap(loading=>["weak","strict"].map(mode=>{
				const [realm,arrangement]=pair.split("/");
				return {
					realm,arrangement,loading,mode,observation: zendCallbackExpected(suite,id)
					, phases: ["ready","autoload","invalid","complete"].map(stage=>({stage,libraries: loading==="startup"||stage==="complete"?["component.so","runtime.so"]:[]}))};
			})))
		});
		for(const id of ["original","boundary"])
{
			checkZendCallbackRun(suite,id,make(id));
			for(const change of [
				e=>e.executions.pop()
				, e=>e.executions[0]=e.executions[1]
				, e=>e.executions[0].phases[1].libraries.push("component.so")

				, e=>{e.executions[0].observation.word_bits=64;}
				, e=>{const o=e.executions[0].observation;if(id==="original")o.callback_calls--;else o.probes.find(x=>x.outcome==="refused").outcome="accepted";}]){
				const bad=make(id);change(bad);assert.throws(()=>checkZendCallbackRun(suite,id,bad));
				}
}
	});
}
test("author-level Fin direction is checked independently of lowered metadata",()=>{
	const ir=callbackFinPhpWasmReview();checkZendCallbackDeclarations("fin",ir);
	const d=ir.declarations.find(d=>d.id==="lean:ReviewedCallbacks.three");
	ir.types.find(t=>t.id===d.parameters[0].type.id).source.extensions["lean-lang.org/refinements"].result.bound="4";
	assert.throws(()=>checkZendCallbackDeclarations("fin",ir));
});

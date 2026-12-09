import assert from "node:assert/strict";
import test from "node:test";
import {callbackFinPhpWasmReview} from "./helpers/callback-fin-php-wasm-fixture.mjs";
import {zendRefinedCallbackSites} from "../scripts/lib/candidate-zend-refined-callbacks.mjs";
function model(){
	const ir=callbackFinPhpWasmReview(),decls=ir.declarations;
	const exports=decls.map(d=>({bindingId:d.id,symbol:d.id.split(".")[1],parameters:d.parameters.map(p=>p.type),result:d.result.type}));
	const callbacks=ir.types.filter(t=>t.kind==="callback").map(t=>({id:t.id,parameters:t.callable.parameters.map(p=>p.type),result:t.callable.result.type,
		refinements:structuredClone(t.source.extensions["lean-lang.org/refinements"])}));
	return {bindingIr:ir,copiedGraph:{exports,callbacks},profile:"php-wasm-copied-v1",pointerBits:32,
		exports:exports.map(e=>({bindingId:e.bindingId,name:e.bindingId.slice(5),symbol:e.symbol+"_lean"}))};
}
test("Fin evidence identifies distinct host and returned-closure slots in both directions",()=>{
	const m=model(),sites=zendRefinedCallbackSites("fin",m);
	assert.deepEqual(sites.map(s=>[s.direction,s.position,s.declaration.split(".")[1],s.refinement.bound]),[
		["closure","callback-parameter","scaler","10"],["host","callback-parameter","visit","5"],
		["closure","callback-result","counter","10"],["host","callback-result","three","3"]]);
	const s=sites[3],find=m=>m.copiedGraph.callbacks.find(c=>c.id===s.callback),fn=m=>m.copiedGraph.exports.find(e=>e.bindingId===s.declaration);
	for(const change of [m=>find(m).refinements.result.bound="5",m=>find(m).result={kind:"primitive",name:"uint32"},
		m=>fn(m).parameters[0]={kind:"named",id:sites[1].callback},m=>m.copiedGraph.callbacks.push(structuredClone(find(m))),
		m=>m.exports.find(e=>e.bindingId===s.declaration).symbol="other_lean",m=>m.pointerBits=64,m=>m.profile="native-library-v1"]){
		const bad=model();change(bad);assert.throws(()=>zendRefinedCallbackSites("fin",bad));
	}
});

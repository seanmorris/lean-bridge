/** Public callback probes and expected outcomes for installed wasm32 PHP clients. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";

const controls={
	fin:["closure-input","!closure-input-refusal","closure-input-recovery","closure-result","host-arguments",
		"!invalid-recovery","!actual-reply-rejection","later-call-recovery","mixed-closure-input",
		"!mixed-closure-input-refusal","mixed-closure-input-recovery","mixed-closure-result"],
	subtype:["host-reply","!invalid-recovery","!actual-reply-rejection","later-call-recovery","mixed-host",
		"closure-input","!closure-input-refusal","closure-input-recovery","mixed-closure","!mixed-closure-refusal"]
};
function probes(suite){
	assert.ok(Object.hasOwn(controls,suite));
	return controls[suite].map(s=>({control:s.replace(/^!/u,""),outcome:s.startsWith("!")?"refused":"accepted"}));
}
export function zendCallbackBoundary(suite,source){
	const names=probes(suite).map(p=>p.control);
	assert.deepEqual([...source.toString().matchAll(/case '([^']+)':/gu)].map(m=>m[1]).sort(),[...names].sort());
	// The PHP probe calls the installed API; it throws on a wrong value, unexpected exception or missing refusal.
	return Buffer.from(source+"\n$probes = [];\nforeach ("+JSON.stringify(names)+" as $control) {\n"
		+"    $probes[] = lean_bridge_callback_probe($control);\n}\n"
		+"echo json_encode(['probes' => $probes, 'word_bits' => PHP_INT_SIZE * 8, 'php' => PHP_VERSION], JSON_THROW_ON_ERROR);\n");
}
export function zendCallbackExpected(suite,id){
	assert.ok(Object.hasOwn(controls,suite));assert.ok(["original","boundary"].includes(id));
	return {...(id==="boundary"?{probes:probes(suite)}:
		{checks:suite==="fin"?23:28,rejections:suite==="fin"?7:9,callback_calls:8}),word_bits:32,php:"8.4.1"};
}
export function checkZendCallbackRows(suite,id,executions){
	assert.deepEqual(executions.map(x=>x.at).sort(),zendFinTuples);
	for(const x of executions)assert.deepEqual(x.observation,zendCallbackExpected(suite,id),x.at);
}
export function checkZendCallbackRun(suite,id,e){
	checkZendCallbackRows(suite,id,e.executions.map(x=>({at:[x.realm,x.arrangement,x.loading,x.mode].join("/"),observation:x.observation})));
	const libs=[basename(e.component.library),basename(e.runtime.library)].sort();assert.equal(new Set(libs).size,2);
	for(const x of e.executions)assert.deepEqual(x.phases.map(p=>({...p,libraries:[...p.libraries].sort()})),
		["ready","autoload","invalid","complete"].map(stage=>({stage,libraries:x.loading==="startup"||stage==="complete"?libs:[]})));
}

/** @file Check caller identity, the original load-order witness and the distinction between a host object and an equal copy. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkJvmWorkerCalls,jvmWorkerSourceWitness,jvmWorkerObjectContract,workerPositions} from "../../scripts/lib/candidate-jvm-worker-evidence.mjs";
const get=k=>readFileSync(k),box={kind: "named",id: "bound:Box"},ir={declarations: [{name: "identity",parameters: [{type: box}],result: {type: box}},{name: "relay",parameters: [{type: box},{type: {kind: "named",id: "callback:visit"}}]}],types: [{id: "callback:visit",kind: "callback",callable: {parameters: [{type: box}],result: {type: box}}}],errors: [{id: "error:JvmCallbackException",documentation: {summary: "retained JVM callback test"}}]};
test("ordinary object identity, not equality, and distinct callback replies appear in both installed clients",()=>{
	const s=jvmWorkerSourceWitness(get);assert.notEqual(s["Installed.java"],s["InstalledKtClient.kt"]);
	assert.throws(()=>jvmWorkerSourceWitness(p=>p.endsWith(".kt")?get(p).toString().replace("result === reply && result !== input","result == reply"):get(p)));
	assert.deepEqual(jvmWorkerObjectContract(ir),{box: box.id,callback: "callback:visit",positions: workerPositions});
	const altered=structuredClone(ir);altered.types[0].callable.result.type={kind: "primitive",name: "uint32"};assert.throws(()=>jvmWorkerObjectContract(altered));
});
test("a skipped language or an exchanged peer package cannot cover the worker pair",()=>{
	const sources=jvmWorkerSourceWitness(get),packs={ordinary: {ir: "ir",receipt: "one",artifacts: ["jar"]},peer: {ir: "peer",receipt: "two",artifacts: ["peer jar"]}};
	const consumers=[
		"ordinary-first: Java: installed class workers, backpressure, exceptions and shutdown"
		, "peer-first: Java: installed class workers, backpressure, exceptions and shutdown"

		, "ordinary-first: Kotlin: installed suspend, Flow and cancellation across bindings"
		, "peer-first: Kotlin: installed suspend, Flow and cancellation across bindings"
		, "Modified worker ledger refused"
		, "Modified worker jni refused"];
	const r={route: "ordinary",publicIr: "ir",positions: workerPositions,sources,consumers,packages: [{name: "workshop",receipt: "one",artifacts: ["jar"]},{name: "workshop-peer",receipt: "two",artifacts: ["peer jar"]}]};
	checkJvmWorkerCalls(r,"ordinary",packs,sources);
	assert.throws(()=>checkJvmWorkerCalls({...r,consumers: consumers.slice(1)},"ordinary",packs,sources));
	assert.throws(()=>checkJvmWorkerCalls({...r,packages: [r.packages[0],r.packages[0]]},"ordinary",packs,sources));
});

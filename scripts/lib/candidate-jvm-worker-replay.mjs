/** @file Join one worker trial to three authenticated packages and the two reports emitted by the installed callers. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {checkJvmWorkerCalls,jvmWorkerRoutes,workerTitle} from "./candidate-jvm-worker-evidence.mjs";

// SHA-256 of each original Maven Central JAR, not a digest derived from the trial.
export const workerSeed={
	"org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar":"65d12d85a3b865c160db9147851712a64b10dadd68b22eea22a95bf8a8670dca",
	"org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/1.8.0/kotlinx-coroutines-core-jvm-1.8.0.jar":"9860906a1937490bf5f3b06d2f0e10ef451e65b95b269f22daf68a3d1f5065c5"
};
export function checkWorkerTrial(pass,packs,sources,tap,observations,receipts){
	assert.ok(["first","second"].includes(pass));
	for(const route of jvmWorkerRoutes)assert.equal(sha256(receipts[route]),packs[route].receipt);
	assert.deepEqual(Object.keys(observations).sort(),["ordinary","reviewed"]);
	const text=tap.toString();checkCorpusTap(text,workerTitle);
	const diag=text.split(/\r?\n/u).filter(l=>l.startsWith("# {")).map(l=>JSON.parse(l.slice(2)));
	const expected=["ordinary","reviewed"].map(route=>{
		const report=observations[route];checkJvmWorkerCalls(report,route,packs,sources);
		return {packages:report.packages,consumers:report.consumers};
	});
	assert.deepEqual(diag,expected);
	return {pass,facts:{packs,observations},tap:sha256(tap)};
}
export function workerComparison(c,identity,trials,events){
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);
	assert.deepEqual(trials[0].facts,trials[1].facts);
	assert.deepEqual(c,{schemaVersion:1,...identity,locked:workerSeed,trials});
	const digest=v=>sha256(canonicalJson(v)),expected=trials.flatMap(t=>[
		t.pass+": building all three fresh releases and running both original Maven clients",
		t.pass+" Maven worker trial "+digest(t)
	]).concat("Maven worker comparison "+digest(c));
	assert.deepEqual(events.filter(e=>/^(?:(?:first|second)(?:: building | Maven worker trial )|Maven worker comparison )/u.test(e)),expected);
}

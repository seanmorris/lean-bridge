/** Historical deployments exercise the independent validator. They cannot qualify new candidate uploads. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkZendCallbackPhp,callbackClientSummary,callbackToolLog} from "../../scripts/lib/candidate-zend-callback-replay.mjs";
import {zendCallbackInputs} from "../../scripts/lib/candidate-zend-refined-callbacks.mjs";
import {zendCallbackExpected} from "../../scripts/lib/candidate-zend-callback-clients.mjs";
const cwd=process.env.LEAN_BRIDGE_ZEND_CALLBACK_INPUT;
const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer:32*2**20});
test("a missing runner fingerprint cannot borrow the previous suite's tool inventory",()=>{
	const paths=["/opt/node/bin/node","/browser/bin/chrome","/usr/bin/php","/usr/bin/composer","build/php-wasm-host/package-lock.json","build/candidate-runtime/php-wasm-runtime/runtime.json"];
	const logs=paths.map(p=>sha256(p)+"  "+p);
	assert.equal(callbackToolLog([...logs,"first","done","setup",...logs,"second"],"second","done").lock,sha256(paths[4]));
	for(const block of [[],logs.slice(1),[...logs,...logs],[...logs.slice(0,2),logs[3],logs[2],...logs.slice(4)]])
		assert.throws(()=>callbackToolLog([...logs,"first","done",...block,"second"],"second","done"));
});
for(const [suite,i] of [["fin","0012"],["subtype","0014"]])test(suite+" callback validator distinguishes generated PHP surfaces, roles and signed observations",{skip:!cwd},async()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
	const inputs=await zendCallbackInputs(cwd,suite),{generateCallablePhpGraphZendAdapter}=await inputs.load("src/backends/php/callable-graph-zend.mjs");
	for(const route of ["ordinary","reviewed"]){
		const path="HEAD:docs/evidence/php-wasm-entry-hosted-20261025/artifacts/"+i+"/output/php-wasm-callback-entry-ci/callback-"+suite+"/"+route+"/";
		const read=n=>JSON.parse(git("show",path+n)),report=read("report.json"),set=report.phpWasm.packageSet;
		for(const pass of [0,1]){
			const model=read("build-"+pass+"/model.json"),generated=generateCallablePhpGraphZendAdapter(model.bindingIr,{finDirections:true});
			checkZendCallbackPhp(generated,set);
			for(const mutate of [s=>delete s.files["composer/src/Api.php"],s=>s.files["component/package/compiled/src/Internal/Wire.php"].sha256="0".repeat(64),
				s=>s.files["composer/src/Extra.php"]={bytes:0,sha256:sha256("")}]){
				const bad=structuredClone(set);mutate(bad);assert.throws(()=>checkZendCallbackPhp(generated,bad));
			}
		}
		const probes=zendCallbackExpected(suite,"boundary").probes,refused=probes.filter(p=>p.outcome==="refused").length;
		assert.deepEqual(report.observation,{accepted:probes.length-refused,controls:probes.length,refused});
		const archives=Object.fromEntries(set.archives.map(a=>[a.role,a.sha256]));
		const rows=["original","boundary"].map((id,k)=>({id,record:sha256(route+id),source:sha256([inputs.client,inputs.bounds][k]["php-wasm"]),
			executions:report.phpWasm.executions.map(e=>({at:[e.realm,e.arrangement,e.loading,e.mode].join("/"),observation:zendCallbackExpected(suite,id)}))}));
		const client={archives,rows};callbackClientSummary(suite,inputs,client,archives);
		for(const mutate of [v=>v.rows.reverse(),v=>v.rows[1].record=v.rows[0].record,v=>v.rows[1].executions.pop(),
			v=>v.rows[1].executions[0].observation.probes.reverse(),v=>v.archives.runtime="1".repeat(64)]){
			const bad=structuredClone(client);mutate(bad);assert.throws(()=>callbackClientSummary(suite,inputs,bad,archives));
		}
	}
});

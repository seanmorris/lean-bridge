/** Validate the independent install, its entire dependency closure, and every observed loading mode. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {checkZendSignatureExecutions} from "./candidate-zend-signatures.mjs";
import {checkZendFinExecutions} from "./candidate-zend-direct-fin.mjs";
import {checkPhpProofExecutions} from "./repaired-php-proof-inputs.mjs";
export const checkStockZendExecutions=(id,which,executions)=>id==="proof"?checkPhpProofExecutions(which,executions):id==="direct-fin"?checkZendFinExecutions(which,executions):checkZendSignatureExecutions(id,which,executions);
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export function checkStockZendSignatureResult(id,s,p,trial){
	const {api,component,runtime}=p.coordinates,cl=trial.clients["php-wasm"];
	assert.deepEqual([s.tree,s.receipt,s.drivers],[trial.release.sourceTree,trial.release.receipt,p.drivers]);hex(s.node);
	assert.deepEqual(s.npm.direct,{[component.name]:component.version});assert.deepEqual(s.composer.direct,{[api.name]:api.version});
	assert.deepEqual(Object.keys(s.npm.packages).sort(),[component.name,runtime.name,"php-wasm"].sort());
	for(const [role,coord] of [["runtime",runtime],["component",component]]){
		const installed=s.npm.packages[coord.name];hex(installed.files);
		assert.deepEqual(installed,{version:coord.version,archive:p.archives[role],files:installed.files,integrity:p.locks[role],dependencies:role==="component"?{[runtime.name]:runtime.version}:{}});
	}
	assert.deepEqual(s.npm.packages["php-wasm"],{version:"0.1.0",archive:"b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",files:"a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23",dependencies:{},integrity:copiedEngineIntegrity});
	assert.deepEqual(s.composer.packages,{[api.name]:{version:api.version,shasum:p.locks.api},"brick/math":{version:"1.0.0",shasum:"e20e8331979e666b341940339c75f2fb0e9244ea"}});
	assert.deepEqual(Object.keys(s.installed).sort(),["boundary","original"]);assert.equal(s.relocated,hash(s.installed));
	const libs=Object.keys(p.libs).sort();
	for(const [i,name] of ["original","boundary"].entries()){
		const record=s.installed[name],row=cl.rows[i];assert.deepEqual([name,record.program,record.executions],[row.id,row.source,row.executions]);hex(record.chromium);hex(record.served);
		checkStockZendExecutions(id,name,record.executions);
		const phases=record.executions.map(({at})=>[at,["ready","autoload","invalid","complete"].map(stage=>[stage,stage==="complete"||at.split("/")[2]==="startup"?libs:[]])]);
		assert.equal(record.phases,hash(phases));
	}
	assert.equal(s.installed.original.chromium,s.installed.boundary.chromium);assert.notEqual(s.installed.original.served,s.installed.boundary.served);
}

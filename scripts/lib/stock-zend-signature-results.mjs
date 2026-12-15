/** @file Validate the independent install, its entire dependency closure, and every observed loading mode. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {checkZendSignatureExecutions} from "./candidate-zend-signatures.mjs";
import {checkZendFinExecutions} from "./candidate-zend-direct-fin.mjs";
import {checkPhpProofExecutions} from "./repaired-php-proof-inputs.mjs";
import {checkZendCallbackRows} from "./candidate-zend-callback-clients.mjs";
import {checkZendSubtypeExecutions} from "./candidate-zend-subtype.mjs";
/**
 * Check every observed loading context against its independent behavioral contract.
 *
 * @param id - Explicit signature, proof, Fin or callback suite.
 * @param which - Original or boundary program.
 * @param executions - Actual public program observations keyed by execution context.
 */
export const checkStockZendExecutions=(id,which,executions)=>id.startsWith("callback-")?checkZendCallbackRows(id.slice(9),which,executions):id==="direct-subtype"?checkZendSubtypeExecutions(which,executions):id==="proof"?checkPhpProofExecutions(which,executions):id==="direct-fin"?checkZendFinExecutions(which,executions):checkZendSignatureExecutions(id,which,executions);
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Preserve the existing historical-trial interface without altering its evidence semantics.
 *
 * @param id - Public signature suite.
 * @param s - Actual independent stock result.
 * @param p - Reopened package identities.
 * @param trial - Actual hosted producer execution trial.
 */
export function checkStockZendSignatureResult(id,s,p,trial)
{
	return checkStockZendInstallationResult(id,s,p,{release: trial.release,expectations: trial.clients["php-wasm"].rows});
}
/**
 * Check real installed results without manufacturing a hosted execution trial for a compiler-only release.
 *
 * @param id - Public signature or callback suite.
 * @param s - Actual fresh stock installation observations.
 * @param p - Independently reopened package identities.
 * @param specimen - Actual compiler release and explicitly separate historical execution expectations.
 */
export function checkStockZendInstallationResult(id,s,p,specimen)
{
	const {release,expectations}=specimen,{api,component,runtime}=p.coordinates;assert.equal(expectations.length,2);
	assert.deepEqual([s.tree,s.receipt,s.drivers],[release.sourceTree,release.receipt,p.drivers]);hex(s.node);
	assert.deepEqual(s.npm.direct,{[component.name]: component.version});assert.deepEqual(s.composer.direct,{[api.name]: api.version});
	assert.deepEqual(Object.keys(s.npm.packages).sort(),[component.name,runtime.name,"php-wasm"].sort());
	for(const [role,coord] of [["runtime",runtime],["component",component]])
	{
		const installed=s.npm.packages[coord.name];hex(installed.files);
		assert.deepEqual(installed,{version: coord.version,archive: p.archives[role],files: installed.files,integrity: p.locks[role],dependencies: role==="component"?{[runtime.name]: runtime.version}:{}});
	}
	assert.deepEqual(s.npm.packages["php-wasm"],{version: "0.1.0",archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23",dependencies: {},integrity: copiedEngineIntegrity});
	assert.deepEqual(s.composer.packages,{[api.name]: {version: api.version,shasum: p.locks.api},"brick/math": {version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"}});
	assert.deepEqual(Object.keys(s.installed).sort(),["boundary","original"]);assert.equal(s.relocated,hash(s.installed));
	const libs=Object.keys(p.libs).sort();
	for(const [i,name] of ["original","boundary"].entries())
	{
		const record=s.installed[name],row=expectations[i];assert.deepEqual([name,record.program,record.executions],[row.id,row.source,row.executions]);hex(record.chromium);hex(record.served);
		checkStockZendExecutions(id,name,record.executions);
		const phases=record.executions.map(({at})=>[at,["ready","autoload","invalid","complete"].map(stage=>[stage,stage==="complete"||at.split("/")[2]==="startup"?libs:[]])]);
		assert.equal(record.phases,hash(phases));
	}
	assert.equal(s.installed.original.chromium,s.installed.boundary.chromium);assert.notEqual(s.installed.original.served,s.installed.boundary.served);
}

/** Authenticate independent Node and Chromium observations after installing the Zend interpreter by name. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {zendWorkerKeys} from "./candidate-zend-worker-cells.mjs";
import {zendWorkerOutputs} from "./candidate-zend-worker-deploy.mjs";
import {zendWorkerControl} from "./repaired-zend-worker-builds.mjs";
const roles=["ordinary","reviewed"];
export function checkZendWorkerInstalls(installed,apps,engine){
	assert.deepEqual(Object.keys(installed).sort(),roles);
	const php={version:engine.version,integrity:engine.integrity,archive:"b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",files:"a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23",dependencies:{}};
	for(const r of roles){
		const {npm,composer}=apps[r].installed;
		assert.deepEqual(npm.direct,{"@example/php-workshop":"1.0.0","@example/php-sidekick":"1.0.0"});
		assert.deepEqual(Object.keys(npm.packages).sort(),["@example/php-sidekick","@example/php-workshop","@lean-bridge/runtime"]);
		const runtime=npm.packages["@lean-bridge/runtime"];assert.deepEqual(runtime.dependencies,{});
		for(const pkg of Object.keys(npm.direct))assert.deepEqual(npm.packages[pkg].dependencies,{"@lean-bridge/runtime":runtime.version});
		assert.deepEqual(apps[r].runs,{installed:zendWorkerOutputs,relocated:zendWorkerOutputs});
		assert.deepEqual(installed[r],{installed:{composer,npm:{direct:{...npm.direct,"php-wasm":"0.1.0"},packages:{...npm.packages,"php-wasm":php}}},runs:apps[r].runs});
	}
}
export async function zendWorkerInstallerControl(){
	const raw=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/zend-worker-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"7bbc255ee91760465dfd1914e83ffbaff181448803aeb484d2b5b46ff9df2da4");
	const {old}=await zendWorkerControl(),{scope,installed,...rest}=JSON.parse(raw);
	assert.equal(scope,"historical-zend-worker-installer-control");assert.equal(canonicalJson({...rest,scope:"installed-zend-worker-pair"}),canonicalJson(old));
	checkZendWorkerInstalls(installed,old.applications,old.engine);return {old,installed,ids:zendWorkerKeys(old)};
}

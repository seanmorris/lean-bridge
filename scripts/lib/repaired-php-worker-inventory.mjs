/** Compare the independent Composer installations with the original native PHP worker witnesses. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpWorkerKeys} from "./candidate-php-worker-cells.mjs";
import {checkInstalledPhpWorker} from "./repaired-php-worker-install.mjs";
const roles=["ordinary","reviewed"];
const controlUrl=new URL("../../docs/evidence/package-repair-f3376a0/php-worker-install-control.json",import.meta.url);
const originalUrl=new URL("../../docs/evidence/candidate-226b7fe8/php-workers.json",import.meta.url);
export function checkPhpWorkerInstallPair(installs,trial){
	assert.deepEqual(Object.keys(installs).sort(),roles);
	for(const role of roles)checkInstalledPhpWorker(installs[role],trial.packs[role],trial.runs[role].original);
}
export async function phpWorkerInstallControl(){
	const [historical,raw]=await Promise.all([readFile(originalUrl),readFile(controlUrl)]);
	assert.equal(sha256(historical),"a20e90490b67180c781f89b124e9a720699beb67f1410fc61c28aeaee05d6671");
	assert.equal(sha256(raw),"10079ef6f4800a32c02644cf6fa4609a34b6a58aca887362a1fd9a7548754caf");
	const {scope,installs,...rest}=JSON.parse(raw),old=JSON.parse(historical);
	assert.equal(scope,"historical-composer-worker-installer-control");assert.equal(canonicalJson({...rest,scope:"installed-composer-workers"}),historical.toString());
	const ids=phpWorkerKeys(old);checkPhpWorkerInstallPair(installs,old.trials[0]);
	return {old,installs,ids};
}

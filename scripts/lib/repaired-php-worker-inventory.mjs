/** @file Compare the independent Composer installations with the original native PHP worker witnesses. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {phpWorkerKeys} from "./candidate-php-worker-cells.mjs";
import {checkInstalledPhpWorker} from "./repaired-php-worker-install.mjs";
import {repairedPhpWorkerLane} from "./candidate-php-worker-replay.mjs";
import {checkPhpWorkerBuilds,phpWorkerFrozenReview} from "./repaired-php-worker-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const roles=["ordinary","reviewed"];
const controlUrl=new URL("../../docs/evidence/package-repair-f3376a0/php-worker-install-control.json",import.meta.url);
const originalUrl=new URL("../../docs/evidence/candidate-226b7fe8/php-workers.json",import.meta.url);
/**
 * Check the Composer worker installations against the requested trial.
 *
 * @param installs - Independent stock-client installation results.
 * @param trial - Expected installation trial.
 */
export function checkPhpWorkerInstallPair(installs,trial)
{
	assert.deepEqual(Object.keys(installs).sort(),roles);
	for(const role of roles)checkInstalledPhpWorker(installs[role],trial.packs[role],trial.runs[role].original);
}
/**
 * Authenticate the original native PHP worker installation as a comparison control.
 */
export async function phpWorkerInstallControl()
{
	const [historical,raw]=await Promise.all([readFile(originalUrl),readFile(controlUrl)]);
	assert.equal(sha256(historical),"a20e90490b67180c781f89b124e9a720699beb67f1410fc61c28aeaee05d6671");
	assert.equal(sha256(raw),"10079ef6f4800a32c02644cf6fa4609a34b6a58aca887362a1fd9a7548754caf");
	const {scope,installs,...rest}=JSON.parse(raw),old=JSON.parse(historical);
	assert.equal(scope,"historical-composer-worker-installer-control");assert.equal(canonicalJson({...rest,scope: "installed-composer-workers"}),historical.toString());
	const ids=phpWorkerKeys(old);checkPhpWorkerInstallPair(installs,old.trials[0]);
	return {old,installs,ids};
}
/**
 * Identify the worker positions exercised by the repaired Composer applications.
 *
 * @param r - Receipt for the repaired release.
 */
export async function repairedPhpWorkerPositions(r)
{
	const {scope,hosted,log,comparison,installs,...c}=r;
	const lane=repairedPhpWorkerLane(49034084315,150824668849),hash=v=>sha256(canonicalJson(v));
	assert.deepEqual([scope,c.schemaVersion,c.candidate,c.verifier,hosted.run,hosted.job,hosted.attempt],
		["repaired-composer-workers",1,workshopPackageProduct,lane.verifier,lane.run,lane.job,1]);
	assert.deepEqual([hash(hosted.uploads),log,comparison],["cba242e1291cab0fbe7860b6abb25c8716dd9d7dbd611ced1fec7c17116fdb55","ea0ee119e839ec4fa86c680df38b5e57b96f5099aecf7fc3f54798a5f7ed5100",hash(c)]);
	const {old,installs: earlier,ids}=await phpWorkerInstallControl();
	assert.deepEqual(c.pins,{...old.pins,"tests/helpers/native-effect-consumers.mjs": "3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285"});
	assert.deepEqual(c.tools,old.tools);checkPhpWorkerBuilds(c.captures,c.trials);
	const review=await readFile(new URL("php-worker-review.json",controlUrl));assert.equal(sha256(review),phpWorkerFrozenReview);
	const binding=hashBindingIr(JSON.parse(review));
	for(const [i,t] of c.trials.entries())
	{
		assert.match(t.tap,/^[0-9a-f]{64}$/u);assert.deepEqual([t.packs,t.runs],[old.trials[i].packs,old.trials[i].runs]);
		for(const b of c.captures[i].builds)assert.equal(b.binding,binding);
	}
	checkPhpWorkerInstallPair(installs,c.trials[0]);assert.deepEqual(installs,earlier);return ids;
}
/**
 * Compare installed native PHP workers with their historical control before assigning positions.
 *
 * @param raw - Unparsed bytes of the retained receipt.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function installedPhpWorkerInventory(raw,occupied)
{
	assert.equal(sha256(raw),"1b27bdb7cd5bef0a36ee202809906dc29e38e8df1292caeeba67020787932cfa");
	const ids=await repairedPhpWorkerPositions(JSON.parse(raw));for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}

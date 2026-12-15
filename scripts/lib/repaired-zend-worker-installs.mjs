/** @file Authenticate independent Node and Chromium observations after installing the Zend interpreter by name. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {zendWorkerKeys} from "./candidate-zend-worker-cells.mjs";
import {zendWorkerOutputs} from "./candidate-zend-worker-deploy.mjs";
import {checkZendWorkerBuilds,zendWorkerControl} from "./repaired-zend-worker-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const roles=["ordinary","reviewed"];
/**
 * Validate the installed PHP-Wasm worker applications and engine.
 *
 * @param installed - Observed deployment of the published package.
 * @param apps - Expected worker applications and their inputs.
 * @param engine - PHP-Wasm interpreter package used by the application.
 */
export function checkZendWorkerInstalls(installed,apps,engine)
{
	assert.deepEqual(Object.keys(installed).sort(),roles);
	const php={version: engine.version,integrity: engine.integrity,archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23",dependencies: {}};
	for(const r of roles)
	{
		const {npm,composer}=apps[r].installed;
		assert.deepEqual(npm.direct,{"@example/php-workshop": "1.0.0","@example/php-sidekick": "1.0.0"});
		assert.deepEqual(Object.keys(npm.packages).sort(),["@example/php-sidekick","@example/php-workshop","@lean-bridge/runtime"]);
		const runtime=npm.packages["@lean-bridge/runtime"];assert.deepEqual(runtime.dependencies,{});
		for(const pkg of Object.keys(npm.direct))assert.deepEqual(npm.packages[pkg].dependencies,{"@lean-bridge/runtime": runtime.version});
		assert.deepEqual(apps[r].runs,{installed: zendWorkerOutputs,relocated: zendWorkerOutputs});
		assert.deepEqual(installed[r],{installed: {composer,npm: {direct: {...npm.direct,"php-wasm": "0.1.0"},packages: {...npm.packages,"php-wasm": php}}},runs: apps[r].runs});
	}
}
/**
 * Load the original worker installation control.
 */
export async function zendWorkerInstallerControl()
{
	const raw=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/zend-worker-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"7bbc255ee91760465dfd1914e83ffbaff181448803aeb484d2b5b46ff9df2da4");
	const {old}=await zendWorkerControl(),{scope,installed,...rest}=JSON.parse(raw);
	assert.equal(scope,"historical-zend-worker-installer-control");assert.equal(canonicalJson({...rest,scope: "installed-zend-worker-pair"}),canonicalJson(old));
	checkZendWorkerInstalls(installed,old.applications,old.engine);return {old,installed,ids: zendWorkerKeys(old)};
}
/**
 * Identify the repaired PHP-Wasm worker positions.
 *
 * @param r - Installation evidence for the selected release.
 */
export async function repairedZendWorkerPositions(r)
{
	const {candidate,verifier,sources,engine,rows,captures,hosted}=r,hash=v=>sha256(canonicalJson(v));
	assert.deepEqual([r.scope,r.schemaVersion,candidate,verifier,hosted.run,hosted.job,hosted.attempt],
		["repaired-installed-zend-workers",1,workshopPackageProduct,"c588d59e27321ce58b7935d70d58658fce4d87e9",49036774655,150833393021,1]);
	assert.deepEqual([hash(hosted.uploads),r.log],["edb900d69f7f5813156300ff7e8752c820c3169c67c251b4514a45debe76af92","db49e19a10d5c1f3aac4b9cc67f63cbfc5a480d83f630ade0df30910c2c77008"]);
	assert.equal(r.comparison,hash({candidate,verifier,sources,engine,evidence: hash(rows),captures}));
	const {old,installed,ids}=await zendWorkerInstallerControl();
	assert.deepEqual([sources,engine,r.archives,r.applications,r.installed],[old.sources,old.engine,old.archives,old.applications,installed]);
	assert.deepEqual(Object.keys(rows).sort(),["ordinary","peer","reviewed"]);
	checkZendWorkerBuilds(captures,rows);
	for(const {builds} of captures)for(const b of builds)
	{
		const {receipt,tree,config,hosts,ir,runtime,binding}=r.archives[b.route],row=rows[b.route];
		assert.deepEqual([b.runtime,b.binding,row.receipt,row.identity,row.ir],[runtime,binding,receipt,{tree,config,hosts},ir]);
	}
	for(const role of roles)
	{
		const row=rows[role],callers=Object.fromEntries(["installed-realms.mjs","installed.mjs","zend-functions.php","zend-installed.php"].map(n=>[n,sources["tests/fixtures/php-wasm-task-owner/"+n]]));
		assert.deepEqual(row.original,{route: role,sources: callers,executions: zendWorkerOutputs,packages: ["peer",role].map(route=>({route,packages: rows[route].packages,receipt: r.archives[route].receipt}))});
		assert.deepEqual(row.consumer,r.applications[role]);
		for(const route of ["peer",role])for(const p of rows[route].packages.filter(p=>p.role!=="api"))
			assert.equal(p.sha256,row.consumer.installed.npm.packages[p.name].archive);
	}
	checkZendWorkerInstalls(r.installed,r.applications,engine);return ids;
}
/**
 * Verify the worker receipt and reject previously credited positions.
 *
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedZendWorkerInventory(raw,occupied)
{
	assert.equal(sha256(raw),"6ee370ab85b5c21f78ebc22f127a23e59ba69332a1c0d2ba329170b3d0fa8a34");
	const ids=await repairedZendWorkerPositions(JSON.parse(raw));for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}

/** @file Attribute the original recursive PHP-Wasm cases only after the repaired archives pass stock npm/Composer installs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addZendRecursiveCells} from "./candidate-zend-recursive-cells.mjs";
import {checkRecursiveZendBuilds,zendRecursiveControl} from "./repaired-zend-recursive-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=x=>sha256(canonicalJson(x)),routes=["ordinary-source","reviewed-ir"];
const read=f=>readFile(new URL("../../docs/evidence/"+f,import.meta.url));
const repaired="package-repair-f3376a0/",verifierId="0895ddc73ec5db78d5a833495f285bd265fe25eb";

/**
 * Check the recursive npm and Composer installs against both author builds.
 *
 * @param installs - Independent stock-client installation results.
 * @param rows - Expected author-route builds and public observations.
 */
export function checkRecursiveZendInstalls(installs,rows)
{
	assert.deepEqual(Object.keys(installs).sort(),routes);assert.deepEqual(rows.map(r=>r.path),routes);
	for(const row of rows)
	{
		const {api,component,runtime}=row.packages,{npm,composer,stages}=installs[row.path];
		assert.deepEqual(npm.direct,{[component.name]: component.version});assert.deepEqual(composer.direct,{[api.name]: api.version});
		assert.deepEqual(Object.keys(npm.packages).sort(),[component.name,runtime.name,"php-wasm"].sort());
		assert.deepEqual(Object.keys(composer.packages).sort(),["brick/math",api.name].sort());
		for(const p of [component,runtime])
		{
			const installed=npm.packages[p.name];assert.deepEqual([installed.version,installed.archive],[p.version,p.archive.sha256]);
			assert.deepEqual(installed.dependencies,p===component?{[runtime.name]: runtime.version}:{});
			assert.match(installed.files,/^[a-f0-9]{64}$/u);assert.match(installed.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);
		}
		const engine=npm.packages["php-wasm"];assert.deepEqual([engine.version,engine.dependencies,engine.archive,engine.files],["0.1.0",{},"b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e","a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23"]);
		assert.equal(composer.packages[api.name].version,api.version);assert.match(composer.packages[api.name].shasum,/^[0-9a-f]{40}$/u);
		assert.deepEqual(composer.packages["brick/math"],{version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"});
		assert.deepEqual(Object.keys(stages).sort(),["installed","relocated"]);assert.deepEqual(stages.installed,stages.relocated);
		const s=stages.installed;assert.deepEqual([s.calls,s.requests,s.sources],[row.calls,row.browserRequests,row.sources]);assert.match(s.result,/^[0-9a-f]{64}$/u);
		assert.match(s.browser.executable,/^[a-f0-9]{64}$/u);assert.match(s.browser.version,/^\d+\.\d+\.\d+\.\d+$/u);
	}
}
/**
 * Replay the original recursive PHP-Wasm installation as a control.
 */
export async function recursiveZendInstallerControl()
{
	const raw=await read(repaired+"zend-recursive-install-control.json");assert.equal(sha256(raw),"0ab5e79130b0b7101d64567d9b718e59c5ea66bfd3c0ff2acf40c4ad43925f6e");
	const old=await zendRecursiveControl(),{scope,installs,...rest}=JSON.parse(raw);assert.equal(scope,"historical-recursive-zend-installer-control");
	assert.deepEqual({...rest,scope: old.scope},old);checkRecursiveZendInstalls(installs,old.rows);
	const exact=new Map(),ledger=JSON.parse(await read("candidate-226b7fe8/ledger.json"));
	assert.equal(addZendRecursiveCells(exact,ledger,()=>Buffer.from(canonicalJson(old))),12);
	return {old,installs,ids: [...exact.keys()]};
}
/**
 * Check the rebuilt recursive PHP-Wasm packages against the original public observations.
 *
 * @param r - Receipt for the repaired release.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function repairedRecursiveZendPositions(r,occupied)
{
	const {old,installs: before,ids}=await recursiveZendInstallerControl();
	const raw=await read(repaired+"zend-recursive-package-delta.json");assert.equal(sha256(raw),"94b667d4b93e30d358cb436ec709e4ee905a16c102c9da23a167243aa81920fe");
	const delta=JSON.parse(raw),{candidate,verifier,suite,test,rows,captures}=r;
	assert.deepEqual([r.schemaVersion,r.scope,candidate,verifier,suite,test,r.inputs,r.trees],[1,"repaired-installed-recursive-zend",workshopPackageProduct,verifierId,old.suite,old.test,old.inputs,old.trees]);
	const [history,repair]=delta.uploads;assert.deepEqual([old.hosted.upload,old.hosted.digest,old.comparison],[history.id,history.digest,history.comparison]);
	assert.deepEqual(r.hosted,{run: repair.run,job: 150843319986,attempt: 1,upload: repair.id,bytes: repair.bytes,digest: repair.digest});
	assert.equal(r.log,"ac8ac949bad5739cc55156f81005ca385439a725dc434e44ccbb7873b561712d");
	assert.equal(hash({candidate,verifier,suite,test,rows,captures}),r.comparison);assert.equal(r.comparison,repair.comparison);
	checkRecursiveZendBuilds(captures,rows);checkRecursiveZendInstalls(r.installs,rows);
	for(const [i,row] of rows.entries())
	{
		const route=row.path,previous=old.rows[i],changes=delta.rows[route],observed=r.installs[route];
		for(const k of ["path","source","tree","binding","runtime","model","loader","libs","host","contract","program","calls"])assert.deepEqual(row[k],previous[k],k);
		const {bundle,...sources}=row.sources,{bundle: originalBundle,...priorSources}=previous.sources;
		assert.deepEqual(sources,priorSources);assert.notEqual(bundle,originalBundle);assert.deepEqual(row.packages.runtime,previous.packages.runtime);
		assert.deepEqual([changes.api.unchanged,changes.component.unchanged,changes.runtime.unchanged,changes.runtime.changed],[18,62,22,{}]);
		const changed=changes.component.changed["compiled/php-wasm-component.json"];
		assert.deepEqual(changed.pair,[previous.component,row.component]);assert.deepEqual(Object.keys(changed.diffs),["/phpHeadersSha256"]);
		assert.deepEqual(observed.npm.packages["php-wasm"],before[route].npm.packages["php-wasm"]);
		assert.deepEqual(observed.npm.packages[row.packages.runtime.name],before[route].npm.packages[row.packages.runtime.name]);
		assert.deepEqual(observed.stages.installed.browser,before[route].stages.installed.browser);
		assert.equal(row.browser.executable,r.tools.chromium);
	}
	for(const id of ids)assert.ok(!occupied.has(id),id);return ids;
}
/**
 * Authenticate the recursive PHP-Wasm receipt before crediting installed fields.
 *
 * @param raw - Unparsed bytes of the retained receipt.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function installedRecursiveZendInventory(raw,occupied)
{
	assert.equal(sha256(raw),"d7ae90098ebe8a4535900563904ae0569c5f9563dd38c458ef3a5d08f395466a");
	return repairedRecursiveZendPositions(JSON.parse(raw),occupied);
}

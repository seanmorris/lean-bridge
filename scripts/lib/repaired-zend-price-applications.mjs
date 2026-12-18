/** @file Validate named dependency resolution and the unchanged client behaviour behind a price receipt. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {checkZendPrices} from "./candidate-zend-fields.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Validate independently installed price applications against the PHP-Wasm producer.
 *
 * @param r - Installation evidence for the selected release.
 * @param proof - Producer evidence for the price application.
 */
export function checkStockPriceApplications(r,proof)
{
	const {original,fields}=proof.groups;assert.deepEqual([r.schemaVersion,r.product,r.run,r.job,r.log,r.pins],[1,proof.candidate,proof.run,proof.job,proof.log,proof.pins]);
	for(const [name,group] of Object.entries(proof.groups))assert.equal(hash(group),proof.pins[name].comparison);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);let tools;
	for(const route of ["ordinary","reviewed"])
	{
		const s=r.routes[route],row=original.records.first.rows[route],f=fields.records[route];
		assert.deepEqual(row,original.records.second.rows[route]);assert.deepEqual([s.receipt,s.tree,s.observer],[row.receipt,row.tree,row.observer]);
		hex(s.node);hex(s.chromium);if(tools)assert.deepEqual([s.node,s.chromium],tools);else tools=[s.node,s.chromium];
		const coords=Object.fromEntries(row.archives.map(a=>[a.role,a])),{component,api,runtime}=coords;
		assert.deepEqual(s.npm.direct,{[component.name]: component.version});assert.deepEqual(s.composer.direct,{[api.name]: api.version});
		assert.deepEqual(Object.keys(s.npm.packages).sort(),[component.name,runtime.name,"php-wasm"].sort());
		for(const a of [component,runtime])
		{
			const p=s.npm.packages[a.name];assert.deepEqual([p.archive,p.version,p.integrity],[a.sha256,a.version,f.dependencies.npm["node_modules/"+a.name].integrity]);hex(p.files);
			assert.deepEqual(p.dependencies,a===runtime?{}:{[runtime.name]: runtime.version});
		}
		const engine=s.npm.packages["php-wasm"];assert.deepEqual(engine,{version: "0.1.0",archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23",dependencies: {},integrity: copiedEngineIntegrity});
		assert.deepEqual(Object.keys(s.composer.packages).sort(),["brick/math",api.name].sort());
		assert.deepEqual(s.composer.packages["brick/math"],{version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"});assert.equal(s.composer.packages[api.name].version,api.version);assert.match(s.composer.packages[api.name].shasum,/^[a-f0-9]{40}$/u);
		assert.deepEqual(s.clients,Object.fromEntries(Object.entries({"application": "structured-types/tariff-zend-application.php","installed.mjs": "structured-types/tariff-zend-host.mjs","installed-node.mjs": "php-wasm-sync-io-probe/installed-node.mjs"}).map(([k,v])=>[k,original.sources["tests/fixtures/"+v]])));
		const sets=s.stages.installed;assert.deepEqual(Object.keys(sets).sort(),["application","fields"]);assert.equal(s.stages.relocated,hash(sets));
		for(const [name,expected] of [["application",row.observations],["fields",f.observations]])
		{
			const x=sets[name];assert.equal(x.program,name==="fields"?fields.programHash:s.clients.application);checkZendPrices(x.observations,name==="fields");assert.deepEqual(x.observations,expected);
		}
	}
	assert.notEqual(r.routes.ordinary.receipt,r.routes.reviewed.receipt);assert.notEqual(r.routes.ordinary.tree,r.routes.reviewed.tree);
}

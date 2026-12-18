/** @file Require all sixteen genuine Envelope contexts on both physical installed placements. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {zendEnvelopeSettings,zendEnvelopeHistory} from "./candidate-zend-envelope-inputs.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stockEnvelopeOutput="Envelope.tree: empty, depth 12, wrong field type rejected, recovery passed";
export const stockEnvelopeNode="53e707c60e849803a4edfdebed16befaebdf7cf24365dc874dafb1d86940c1e6";
/** All original contexts, including both weak/strict browser loading modes. */
export function stockEnvelopeContexts()
{
	const contexts=[];for(const strict of [true,false])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const host of ["Node","Chromium"])contexts.push({strict,mode,loading,host});return contexts;
}
/**
 * Validate observations rather than inferring a host or author from its neighbor.
 *
 * @param runs - Actual ordered public caller executions from one physical placement.
 */
export function checkStockEnvelopeRuns(runs)
{
	assert.deepEqual(runs,stockEnvelopeContexts().map(c=>({...c,observed: stockEnvelopeOutput})));
}
/**
 * Join installed provider coordinates, unchanged programs and both full sets of observations to actual compiler archives.
 *
 * @param stock - Fresh source-free installation and execution record.
 * @param row - Complete independently authenticated compiler author.
 */
export function checkStockEnvelopeInstallation(stock,row)
{
	const {packages: p,release}=row,h=zendEnvelopeHistory(),app=zendEnvelopeSettings.npm.name,api=zendEnvelopeSettings.composer.name,runtime=p.coordinates.runtime.name;assert.deepEqual([stock.receipt,stock.tree,stock.programs["consumer.php"],stock.programs["installed.mjs"]],[release.receipt,release.sourceTree,h.caller,h.driver]);assert.deepEqual(stock.npm.direct,{[app]: "1.0.0"});assert.deepEqual(stock.composer.direct,{[api]: "1.0.0"});assert.deepEqual(Object.keys(stock.npm.packages).sort(),[app,runtime,"php-wasm"].sort());assert.deepEqual(Object.keys(stock.composer.packages).sort(),["brick/math",api].sort());for(const role of ["component","runtime"])
	{
		const n=p.coordinates[role].name,v=stock.npm.packages[n],prefix=role+"/package/",files=row.inspection.files,expectedFiles=sha256(JSON.stringify(Object.keys(files).filter(f=>f.startsWith(prefix)).sort().map(f=>[f.slice(prefix.length),files[f].sha256])));assert.deepEqual([v.version,v.archive,v.integrity,v.files],[p.coordinates[role].version,p.archives[role],p.locks[role],expectedFiles]);
	}assert.deepEqual(stock.npm.packages[app].dependencies,{[runtime]: p.coordinates.runtime.version});assert.deepEqual(stock.npm.packages[runtime].dependencies,{});const engine=stock.npm.packages["php-wasm"];assert.deepEqual(engine,{version: "0.1.0",integrity: copiedEngineIntegrity,archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",dependencies: {},files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23"});assert.deepEqual(stock.composer.packages[api],{version: "1.0.0",shasum: p.locks.api});assert.match(stock.composer.packages["brick/math"].shasum,/^[a-f0-9]{40}$/u);for(const key of ["node","chromium"])assert.match(stock[key],/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(stock.programs).sort(),["consumer.php","installed-node.mjs","installed.mjs"]);assert.equal(stock.programs["installed-node.mjs"],stockEnvelopeNode);assert.deepEqual(Object.keys(stock.placements),["installed","relocated"]);for(const placement of Object.values(stock.placements))
	{
		checkStockEnvelopeRuns(placement.runs);assert.match(placement.deployment,/^[a-f0-9]{64}$/u);assert.equal(placement.browser.length,8);const expected=stockEnvelopeContexts().filter(c=>c.host==="Chromium");for(const [i,observation]of placement.browser.entries())
		{
			const {requests,diagnostics,...context}=observation;assert.deepEqual(context,expected[i]);assert.deepEqual(diagnostics,[]);assert.ok(requests.some(r=>r.path==="installed.mjs"));assert.ok(requests.some(r=>r.path==="node_modules/php-wasm/PhpWeb.mjs"));assert.ok(requests.some(r=>r.path.startsWith("node_modules/php-wasm/")&&r.path.endsWith(".wasm")));assert.equal(new Set(requests.map(r=>r.path)).size,requests.length);for(const lib of Object.values(p.libs))assert.equal(requests.filter(r=>r.sha256===lib.sha256&&r.bytes===lib.bytes).length,1,"actual required wasm library");for(const r of requests)
			{assert.match(r.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(r.bytes)&&r.bytes>0);assert.ok(!r.path.startsWith("/")&&!r.path.split("/").includes(".."));}
		}
	}assert.deepEqual(stock.placements.relocated,stock.placements.installed);assert.equal(stock.relocated,hash(stock.placements.relocated));
}

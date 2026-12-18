/** @file Require all sixteen genuine Ticket contexts on both physical installed placements. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {zendTicketHistory} from "./candidate-zend-ticket-inputs.mjs";
import {zendTicketInputPins} from "./repaired-zend-ticket-build.mjs";
import {brickMathSources} from "../../src/backends/php/brick-math.mjs";
const zendTicketSettings=zendTicketInputPins().authors.ordinary.config.targets["php-wasm"];
const hash=v=>sha256(canonicalJson(v));
export const stockTicketOutput=[["0","42","42"],["71","4294967295","4294967295"]];
export const stockTicketNode="53e707c60e849803a4edfdebed16befaebdf7cf24365dc874dafb1d86940c1e6";
/** All original contexts, including both weak/strict browser loading modes. */
export function stockTicketContexts()
{
	const contexts=[];for(const strict of [true,false])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const host of ["Node","Chromium"])contexts.push({strict,mode,loading,host});return contexts;
}
/**
 * Validate observations rather than inferring a host or author from its neighbor.
 *
 * @param runs - Actual ordered public caller executions from one physical placement.
 */
export function checkStockTicketRuns(runs)
{
	assert.deepEqual(runs,stockTicketContexts().map(c=>({...c,observed: stockTicketOutput})));
}
/**
 * Join installed provider coordinates, unchanged programs and both full sets of observations to actual compiler archives.
 *
 * @param stock - Fresh source-free installation and execution record.
 * @param row - Complete independently authenticated compiler author.
 */
export function checkStockTicketInstallation(stock,row)
{
	const {packages: p,release}=row,h=zendTicketHistory(),app=zendTicketSettings.npm.name,api=zendTicketSettings.composer.name,runtime=p.coordinates.runtime.name;assert.deepEqual([stock.receipt,stock.tree,stock.programs["consumer.php"],stock.programs["installed.mjs"]],[release.receipt,release.sourceTree,h.caller,h.driver]);assert.deepEqual(stock.npm.direct,{[app]: "1.0.0"});assert.deepEqual(stock.composer.direct,{[api]: "1.0.0"});assert.deepEqual(Object.keys(stock.npm.packages).sort(),[app,runtime,"php-wasm"].sort());assert.deepEqual(Object.keys(stock.composer.packages).sort(),["brick/math",api].sort());for(const role of ["component","runtime"])
	{
		const n=p.coordinates[role].name,v=stock.npm.packages[n],prefix=role+"/package/",files=row.inspection.files,expectedFiles=sha256(JSON.stringify(Object.keys(files).filter(f=>f.startsWith(prefix)).sort().map(f=>[f.slice(prefix.length),files[f].sha256])));assert.deepEqual([v.version,v.archive,v.integrity,v.files],[p.coordinates[role].version,p.archives[role],p.locks[role],expectedFiles]);
	}assert.deepEqual(stock.npm.packages[app].dependencies,{[runtime]: p.coordinates.runtime.version});assert.deepEqual(stock.npm.packages[runtime].dependencies,{});const engine=stock.npm.packages["php-wasm"];assert.deepEqual(engine,{version: "0.1.0",integrity: copiedEngineIntegrity,archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",dependencies: {},files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23"});assert.deepEqual(stock.composer.packages[api],{version: "1.0.0",shasum: p.locks.api});assert.deepEqual(stock.composer.packages["brick/math"],{version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"});checkStockTicketFiles(stock,row);for(const key of ["node","chromium"])assert.match(stock[key],/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(stock.programs).sort(),["consumer.php","installed-node.mjs","installed.mjs"]);assert.equal(stock.programs["installed-node.mjs"],stockTicketNode);assert.deepEqual(Object.keys(stock.placements),["installed","relocated"]);for(const placement of Object.values(stock.placements))
	{
		checkStockTicketRuns(placement.runs);assert.equal(placement.deployment,hash(stock.files));assert.equal(placement.browser.length,8);const expected=stockTicketContexts().filter(c=>c.host==="Chromium");for(const [i,observation]of placement.browser.entries())
		{
			const {requests,diagnostics,...context}=observation;assert.deepEqual(context,expected[i]);assert.deepEqual(diagnostics,[]);assert.ok(requests.some(r=>r.path==="installed.mjs"));assert.ok(requests.some(r=>r.path==="node_modules/php-wasm/PhpWeb.mjs"));assert.ok(requests.some(r=>r.path.startsWith("node_modules/php-wasm/")&&r.path.endsWith(".wasm")));assert.equal(new Set(requests.map(r=>r.path)).size,requests.length);for(const lib of Object.values(p.libs))assert.equal(requests.filter(r=>r.sha256===lib.sha256&&r.bytes===lib.bytes).length,1,"actual required wasm library");for(const r of requests)
			{assert.match(r.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(r.bytes)&&r.bytes>0);assert.ok(!r.path.startsWith("/")&&!r.path.split("/").includes(".."));assert.deepEqual({bytes: r.bytes,sha256: r.sha256},stock.files[r.path]);}
		}
	}assert.deepEqual(stock.placements.relocated,stock.placements.installed);assert.equal(stock.relocated,hash(stock.placements.relocated));
}

/**
 * Require exact generated packages, the genuine interpreter and unchanged public callers, not merely a self-consistent inventory hash.
 *
 * @param stock - Real fresh installed result with its complete closed namespace.
 * @param row - Independently authenticated compiler packages and archive members.
 */
export function checkStockTicketFiles(stock,row)
{
	const files=stock.files,known=new Set(["node_modules/.package-lock.json"]),subset=(map,prefix)=>Object.fromEntries(Object.entries(map).filter(([p])=>p.startsWith(prefix)).map(([p,v])=>[p.slice(prefix.length),v]));for(const role of ["api","component","runtime"])
	{
		const from=role==="api"?"composer/":role+"/package/",prefix=(role==="api"?"vendor/":"node_modules/")+row.packages.coordinates[role].name+"/",expected=subset(row.inspection.files,from);assert.deepEqual(subset(files,prefix),expected);for(const path of Object.keys(expected))known.add(prefix+path);
	}const engine=subset(files,"node_modules/php-wasm/");assert.equal(sha256(JSON.stringify(Object.keys(engine).sort().map(p=>[p,engine[p].sha256]))),"a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23");for(const path of Object.keys(engine))known.add("node_modules/php-wasm/"+path);const brick=Object.fromEntries(Object.entries(brickMathSources()).map(([p,b])=>[p,{bytes: Buffer.byteLength(b),sha256: sha256(b)}]));assert.deepEqual(subset(files,"vendor/brick/math/"),brick);for(const path of Object.keys(brick))known.add("vendor/brick/math/"+path);for(const path of ["autoload_classmap.php","autoload_files.php","autoload_namespaces.php","autoload_psr4.php","autoload_real.php","autoload_static.php","ClassLoader.php","installed.json","installed.php","InstalledVersions.php","LICENSE","platform_check.php"])known.add("vendor/composer/"+path);for(const path of ["vendor/autoload.php","package.json","package-lock.json","composer.json","composer.lock","consumer.php","installed-node.mjs","installed.mjs","index.html"])known.add(path);assert.deepEqual(Object.keys(files).sort(),[...known].sort());for(const path of ["consumer.php","installed.mjs","installed-node.mjs"])assert.equal(files[path].sha256,stock.programs[path]);for(const id of Object.values(files))
	{assert.match(id.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(id.bytes)&&id.bytes>=0);}
}

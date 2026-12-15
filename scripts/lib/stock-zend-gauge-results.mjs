/** @file Require both installed Gauge components, genuine interpreter and complete unchanged public observations at both placements. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {brickMathSources} from "../../src/backends/php/brick-math.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {zendGaugeHistory} from "./candidate-zend-gauge-inputs.mjs";
const hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: Buffer.byteLength(b),sha256: sha256(b)}),subset=(files,prefix)=>Object.fromEntries(Object.entries(files).filter(([p])=>p.startsWith(prefix)).map(([p,id])=>[p.slice(prefix.length),id]));
export const stockGaugeOutput="Gauge: alias, invalid field, recovery, swapped identities, sibling values and peer mutation passed";
export const stockGaugeExpected={code: 0,stdout: stockGaugeOutput,stderr: ""};
/** All original embedded/Composer and Node/browser contexts, without inferring one from another. */
export const stockGaugeContexts=()=>["embedded","composer"].flatMap(mode=>["Node","Chromium"].map(host=>({host,mode})));
/**
 * Read the actual independently reopened package inventory from either compiler generation.
 *
 * @param row - Complete original or repaired compiler author.
 */
export const stockGaugeInventory=row=>row.original?row.original.cold[0].inventory:row.builds[0].data.inventory;

/**
 * Reject extra installed adapters while allowing only normal npm and Composer bookkeeping around the exact packages and original application.
 *
 * @param stock - Actual fresh stock installation and complete installed inventory.
 * @param primary - Authenticated full Workshop/Gauge compiler author.
 * @param peer - Authenticated independent Sidekick author.
 */
export function checkStockGaugeFiles(stock,primary,peer)
{
	const files=stock.files,roles=[primary,peer],known=new Set(["node_modules/.package-lock.json"]),engine=subset(files,"node_modules/php-wasm/");for(const row of roles)
	{
		const p=row.release,inventory=stockGaugeInventory(row);for(const [role,root]of [["component","node_modules/"],["api","vendor/"]])
		{
			const prefix=root+p.coordinates[role].name+"/";assert.deepEqual(subset(files,prefix),inventory[role]);for(const path of Object.keys(inventory[role]))known.add(prefix+path);
		}
	}const runtime="node_modules/"+primary.release.coordinates.runtime.name+"/";assert.deepEqual(subset(files,runtime),stockGaugeInventory(primary).runtime);for(const path of Object.keys(stockGaugeInventory(primary).runtime))known.add(runtime+path);assert.equal(sha256(JSON.stringify(Object.keys(engine).sort().map(p=>[p,engine[p].sha256]))),"a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23");for(const path of Object.keys(engine))known.add("node_modules/php-wasm/"+path);
	const brick=brickMathSources();assert.deepEqual(subset(files,"vendor/brick/math/"),Object.fromEntries(Object.entries(brick).map(([p,b])=>[p,identity(b)])));for(const path of Object.keys(brick))known.add("vendor/brick/math/"+path);for(const name of ["autoload_classmap.php","autoload_files.php","autoload_namespaces.php","autoload_psr4.php","autoload_real.php","autoload_static.php","ClassLoader.php","installed.json","installed.php","InstalledVersions.php","LICENSE","platform_check.php"])known.add("vendor/composer/"+name);known.add("vendor/autoload.php");for(const path of ["package.json","package-lock.json","composer.json","composer.lock","gauge.php","node.mjs","installed.mjs","index.html","vendor-files.json"])known.add(path);assert.deepEqual(Object.keys(files).sort(),[...known].sort());for(const id of Object.values(files))
	{assert.match(id.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(id.bytes)&&id.bytes>=0);}assert.equal(files["gauge.php"].sha256,stock.programs["consumer.php"]);for(const path of ["node.mjs","installed.mjs"])assert.equal(files[path].sha256,stock.programs[path]);
}

/**
 * Join actual fresh graph selection, source-free public calls and served wasm providers to both complete compiler handoffs.
 *
 * @param stock - Actual independently installed application result.
 * @param primary - Complete ordinary/reviewed Workshop author.
 * @param peer - Independent Sidekick author from the same compiler generation.
 */
export function checkStockGaugeInstallation(stock,primary,peer)
{
	const p=primary.release,q=peer.release,components=[p,q],runtime=p.coordinates.runtime.name,app=p.coordinates.component.name,other=q.coordinates.component.name,api=p.coordinates.api.name,peerApi=q.coordinates.api.name;assert.equal(runtime,"@lean-bridge/runtime");assert.deepEqual([p.coordinates.runtime,p.archives.runtime,p.locks.runtime],[q.coordinates.runtime,q.archives.runtime,q.locks.runtime]);assert.deepEqual(stock.receipts,{primary: p.receipt,peer: q.receipt});assert.deepEqual(stock.programs,zendGaugeHistory().independent.applications.ordinary.clients);assert.deepEqual(stock.npm.direct,{[app]: "1.0.0",[other]: "1.0.0","php-wasm": "0.1.0"});assert.deepEqual(Object.keys(stock.npm.packages).sort(),[app,other,runtime,"php-wasm"].sort());assert.deepEqual(stock.composer.direct,{[api]: "1.0.0",[peerApi]: "1.0.0"});assert.deepEqual(Object.keys(stock.composer.packages).sort(),[api,peerApi,"brick/math"].sort());for(const [i,row]of [primary,peer].entries())
	{
		const r=components[i],inventory=stockGaugeInventory(row);for(const role of ["component","runtime"])
		{
			const selected=stock.npm.packages[r.coordinates[role].name];assert.deepEqual(selected,{version: r.coordinates[role].version,archive: r.archives[role],integrity: r.locks[role],dependencies: role==="component"?{[runtime]: r.coordinates.runtime.version}:{},files: sha256(JSON.stringify(Object.keys(inventory[role]).sort().map(p=>[p,inventory[role][p].sha256])))});
		}assert.deepEqual(stock.composer.packages[r.coordinates.api.name],{version: "1.0.0",shasum: r.locks.api});
	}assert.deepEqual(stock.npm.packages["php-wasm"],{version: "0.1.0",archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",integrity: copiedEngineIntegrity,dependencies: {},files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23"});assert.deepEqual(stock.composer.packages["brick/math"],{version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"});checkStockGaugeFiles(stock,primary,peer);for(const key of ["node","chromium"])assert.match(stock[key],/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(stock.placements),["installed","relocated"]);for(const placement of Object.values(stock.placements))
	{
		assert.deepEqual(placement.runs,stockGaugeContexts().map(c=>({...c,...stockGaugeExpected})));assert.equal(placement.deployment,hash(stock.files));assert.equal(placement.browser.length,2);for(const [i,b]of placement.browser.entries())
		{
			assert.equal(b.mode,["embedded","composer"][i]);assert.deepEqual(b.diagnostics,[]);const requests=b.requests;assert.equal(new Set(requests.map(r=>r.path)).size,requests.length);for(const r of requests)assert.deepEqual({bytes: r.bytes,sha256: r.sha256},stock.files[r.path]);for(const row of components)
			{
				const a=row.assets.component,path="node_modules/"+a.package+"/"+a.path;assert.equal(requests.filter(r=>r.path===path&&r.sha256===a.sha256&&r.bytes===a.bytes).length,1);assert.ok(requests.some(r=>r.path==="node_modules/"+row.coordinates.component.name+"/index.mjs"));
			}const main=p.assets.runtime;assert.ok(requests.some(r=>r.path==="node_modules/"+main.package+"/"+main.path&&r.sha256===main.sha256&&r.bytes===main.bytes));assert.ok(requests.some(r=>components.some(row=>r.path==="node_modules/"+row.assets.broker.package+"/"+row.assets.broker.path&&r.sha256===row.assets.broker.sha256&&r.bytes===row.assets.broker.bytes)));assert.ok(requests.some(r=>r.path==="installed.mjs"));assert.ok(requests.some(r=>r.path==="node_modules/php-wasm/PhpWeb.mjs"));
		}
	}assert.deepEqual(stock.placements.installed,stock.placements.relocated);assert.equal(stock.relocated,hash(stock.placements.relocated));
}

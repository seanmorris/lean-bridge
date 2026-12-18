/** @file Credit the two scalar Fin positions on both PHP-Wasm author routes, not one cell per execution mode. */
import assert from "node:assert/strict";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {addDirectFinHostCells} from "./candidate-direct-fin-host-cells.mjs";
import {zendFinBoundary,zendFinSettings,zendFinSources,zendFinTrees} from "./candidate-zend-direct-fin.mjs";
import {zendDirectFinTrial,zendDirectVerifier} from "./candidate-zend-direct-fin-replay.mjs";
const host="php-wasm",hex=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
/**
 * Match the shipped packages and tools to the release used to test direct PHP-Wasm Fin arguments and results.
 *
 * @param release - Recorded release with its archive inventory.
 * @param packages - Component and runtime package details from the replay.
 * @param tools - Toolchain identities captured during installation.
 */
function check(release,packages,tools)
{
	assert.deepEqual(Object.keys(packages),["zend"]);const p=packages.zend,roles=["api","component","runtime"];
	for(const obj of [release.archives,p.archives,p.coordinates,p.locks])assert.deepEqual(Object.keys(obj).sort(),roles);
	assert.deepEqual(p.tools,tools);assert.deepEqual(p.drivers,phpWasmDriverHashes);assert.equal(p.runtime,tools.runtime);
	assert.match(tools.node,/^v22\./u);[tools.nodeSha,tools.lock,tools.chromium,p.api,p.component,p.runtime,p.loader,p.fileSet].forEach(hex);
	assert.equal(p.declarations,"079a3a8ce6adcb3a5b4a9b4a06cfda8655985f736ff6dcdea504c4a6b0a2fba0");
	const {npm,composer}=zendFinSettings[host];
	assert.deepEqual(p.coordinates,{api: composer,component: npm,runtime: {name: "@lean-bridge/php-wasm-copied-runtime",version: "0.0.0-copied1."+p.loader}});
	const paths={api: "lean-bridge-native-fin-wasm-1.0.0-php-wasm.zip",component: npm.name+"-1.0.0.tgz",runtime: "lean-bridge-php-wasm-copied-runtime-"+p.coordinates.runtime.version+".tgz"};
	for(const role of roles)
	{
		const a=release.archives[role];hex(a.sha256);positive(a.bytes);assert.equal(a.sha256,p.archives[role]);
		assert.equal(a.path,"packages/php-wasm/archives/"+paths[role]);assert.match(p.locks[role],role==="api"?/^[0-9a-f]{40}$/u:/^sha512-[a-zA-Z0-9+/]{86}==$/u);
	}
	assert.equal(new Set(Object.values(p.archives)).size,3);
	const names=Object.keys(p.libs).sort();assert.equal(names.length,2);assert.match(names[0],/^liblean_bridge_php_wasm_copied_[a-f0-9]{20}\.so$/u);
	assert.equal(names[1],"php8.4-lb_native_fin_"+release.binding.slice(0,16)+".so");
	for(const v of Object.values(p.libs))
	{hex(v.sha256);positive(v.bytes);}return p.archives.component;
}
/**
 * Register verified positions for direct PHP-Wasm Fin arguments and results.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export const addZendDirectFinCells=(exact,ledger,read)=>addDirectFinHostCells(exact,ledger,read,{pin: "zendDirectFin",name: "zend-direct-fin",profile: host,maxMiB: 128,verifier: zendDirectVerifier,sources: zendFinSources,trees: zendFinTrees,bounds: {[host]: zendFinBoundary},check,trial: zendDirectFinTrial});

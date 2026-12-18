/** @file Validate both producer copies, then bind every independent installation back to the exact archive and caller. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {checkZendCallbackRun} from "./candidate-zend-callback-clients.mjs";
import {checkZendCallbackDeclarations,zendCallbackPins} from "./candidate-zend-refined-callbacks.mjs";
import {callbackClientSummary,callbackReplayPins} from "./candidate-zend-callback-replay.mjs";
import {checkedZendPackageKeys} from "./candidate-zend-signature-cells.mjs";
import {checkInstalledZendDeployment} from "./candidate-zend-direct-fin-replay.mjs";

const host="php-wasm",hash=x=>sha256(canonicalJson(x)),hex=x=>assert.match(x,/^[a-f0-9]{64}$/u);
export const callbackProducer={run: 48424254401,job: 148733475777,verifier: "f105eb0d5f371139831e698bd848b0849efc02b4"};
export const callbackIndependent="5da10ff8c08c294c67185249f9ae432526bf5b28";
const originals={fin: "reviewed-callback-fin-consumers",subtype: "callback-subtype-consumers"};
/**
 * Select the required PHP-Wasm callback sites from the public contract.
 *
 * @param suite - Selected application or signature suite.
 * @param contract - Expected public operation and value types.
 */
function slots(suite,contract)
{
	assert.equal(hash(contract),zendCallbackPins[suite].sites);
	assert.deepEqual(contract.map(x=>[x.shape,x.direction,x.position]),["callback-parameter","callback-result"].flatMap(pos=>
		["closure","host"].map(direction=>[suite,direction,pos])));
}
/**
 * Derive the verified callback positions from a PHP-Wasm receipt.
 *
 * @param r - Installation evidence for the selected release.
 * @param suite - Selected application or signature suite.
 * @param inputs - Pinned source files and tool inputs.
 */
export function zendCallbackReceiptKeys(r,suite,inputs)
{
	const pins=callbackReplayPins(suite),original=sha256(inputs.client[host]),boundary=sha256(inputs.bounds[host]);
	assert.equal(r.freshVerifier,callbackIndependent);assert.equal(hash(inputs.sources),pins.sources);checkZendCallbackDeclarations(suite,inputs.review);
	const contract=r.routes[routes[0]].trials.first.release.contract;slots(suite,contract);
	const tools=r.hosted.tools;assert.deepEqual(Object.keys(tools).sort(),["chromium","composer","lock","nodeSha","php","runtime"]);Object.values(tools).forEach(hex);
	const keys=checkedZendPackageKeys(r,{
		id: suite
		, scope: "fresh-installed-php-wasm-refined-callbacks"
		, producer: callbackProducer
		, pins
		, settings: inputs.settings[host]
		, review: inputs.review
		, contract
		, original
		, boundary
		, clientKey: "tests/fixtures/"+originals[suite]+"/php-wasm.php"
		, boundKey: "verifier:installed-boundary.php"
		, maxMiB: 192
		, checkPublic: d=>assert.deepEqual(d,contract)
		, checkClient: (id,_hashes,c,a)=>callbackClientSummary(id,inputs,c,a)
		, positions: ["callback-parameter","callback-result"].map(pos=>[suite,pos])});
	for(const route of routes)
	{
		const {group,packages,trials}=r.routes[route];
		for(const k of ["chromium","lock","nodeSha","runtime"])assert.equal(group.tools[k],tools[k]);
		for(const pass of ["first","second"])assert.deepEqual(packages.zend.declarations,trials[pass].release.contract);
	}
	checkFreshCallbackBindings(r,suite);return keys;
}
/**
 * Check the binding identities from the independent callback replay.
 *
 * @param r - Installation evidence for the selected release.
 * @param suite - Selected application or signature suite.
 */
export function checkFreshCallbackBindings(r,suite)
{
	const names=[],seen=new Set(),before=new Set();assert.equal(r.fresh.length,8);
	for(const route of routes)
	{
		const {trials}=r.routes[route];
		for(const pass of ["first","second"])for(const row of trials[pass].clients[host].rows)
		{
			const f=r.fresh[names.length],name=[suite,route,pass,row.id].join("-")+".json";names.push(name);
			assert.deepEqual([f.file,f.original,f.receipt],[name,row.record,trials[pass].release.receipt]);hex(f.sha256);
			seen.add(f.sha256);before.add(f.original);
		}
	}
	assert.equal(seen.size,8);assert.equal(before.size,8);
	for(const h of seen)assert.ok(!before.has(h),"a producer installation was reused in place of a fresh record");
}
/**
 * Check the independent raw record as well as its compact, logged digest.
 *
 * @param bytes - Original archive or receipt bytes.
 * @param r - Installation evidence for the selected release.
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param row - Recorded observations for one author route.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkFreshCallbackRecord(bytes,r,suite,route,pass,row,inputs)
{
	const t=r.routes[route].trials[pass],pkg=r.routes[route].packages.zend,raw=JSON.parse(bytes),e=raw.phpWasm;
	const file=[suite,route,pass,row.id].join("-")+".json",hits=r.fresh.filter(f=>f.file===file);assert.equal(hits.length,1);
	assert.equal(bytes.toString(),canonicalJson(raw));assert.equal(sha256(bytes),hits[0].sha256);assert.equal(hits[0].original,row.record);assert.equal(hits[0].receipt,t.release.receipt);
	checkZendCallbackRun(suite,row.id,e);if(row.id==="original")inputs.checkOriginal(e);
	assert.deepEqual(raw.observation,e.executions[0].observation);
	const normalized=e.executions.map(x=>({at: [x.realm,x.arrangement,x.loading,x.mode].join("/"),observation: x.observation})).sort((a,b)=>a.at.localeCompare(b.at));
	assert.deepEqual(normalized,row.executions);
	const set=e.packageSet;
	assert.deepEqual([hash(set.files),set.componentIdentity,set.loaderIdentity,set.runtimeIdentity],[pkg.fileSet,pkg.component,pkg.loader,pkg.runtime]);
	assert.deepEqual([e.component.modelSha256,e.component.bindingIrSha256,e.component.runtimeIdentity,hash(e.runtime)],[t.release.model,t.release.binding,pkg.runtime,pkg.runtime]);
	assert.deepEqual(set.npmSettings,inputs.settings[host].npm);assert.deepEqual(set.composerSettings,inputs.settings[host].composer);
	assert.deepEqual(set.archives.map(a=>a.role).sort(),["api","component","runtime"]);
	for(const a of set.archives)
	{assert.equal(a.sha256,pkg.archives[a.role]);assert.deepEqual(t.release.archives[a.role],{path: "packages/php-wasm/archives/"+a.archive,bytes: a.bytes,sha256: a.sha256});}
	const sources={[row.id]: Object.fromEntries(["weak","strict"].map(m=>[m,inputs.adapt((row.id==="original"?inputs.client:inputs.bounds)[host],m)]))};
	const names=Object.fromEntries(Object.entries(pkg.coordinates).map(([k,p])=>[k,p.name]));
	const tools={node: e.nodeVersion,nodeSha: e.nodeSha256,chromium: e.browserSha256};assert.match(tools.node,/^v22\./u);
	for(const v of [tools.nodeSha,tools.chromium,e.composer.hostSha256,e.composer.composerSha256])hex(v);
	checkInstalledZendDeployment(e,row.id,{...pkg,tools},{set,manifest: e.component,runtime: e.runtime,sources,request: inputs.request,names});
	return file;
}

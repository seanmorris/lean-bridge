/** @file Recheck an app's two resolved dependency graphs and every Node/Chromium result against its hosted callers. */
import assert from "node:assert/strict";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {zendOwnerCalls,zendOwnerOrigin} from "./repaired-zend-owner-builds.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const engine={
	version: "0.1.0"
	, archive: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e"
	, integrity: copiedEngineIntegrity
	, dependencies: {}
	, files: "a2c620c7d40442ce564ea24b8993936744cefbc4afe741259c3a94e28e447e23"};
export const zendOwnerStockControls=Object.freeze({
	"ordinary-full": "b82976009e24930edcc79f446456a62243cecbe68ff5539201a435e39d84deda"
	, "ordinary-result-only": "24802ff7341059db0f2517f26bb798b019a5b56b10efb9721c5bad2a6a71eba8"
	, "reviewed-full": "2ecd77bfcf3838bc04b0ffe43c8db9ad2f11eeca22e2e57ccaaa415325190520"
	, "reviewed-result-only": "b7a8c6f5387ec9d261793c7b02a3c4fe17771b5a0daa91a00e1bcff62b723fc2"
});
/**
 * Decode the pinned PHP-Wasm ownership receipt.
 *
 * @param raw - Bytes of the retained receipt.
 * @param pin - Required digest of the original evidence.
 */
export function unpackZendOwnerStock(raw,pin)
{
	assert.match(pin,/^[a-f0-9]{64}$/u);assert.equal(sha256(raw),pin);
	const b=gunzipSync(raw,{maxOutputLength: 8<<20}),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;
}
/**
 * Recover ownership caller inputs from the original evidence.
 *
 * @param o - Observation for the selected ownership case.
 */
export function zendOwnerCallerInputs(o)
{
	const browser=x=>({observations: x.observations.map(({executions,...b})=>({...b,count: executions.length}))}),x=o.crossRuntime;
	return {
		reviewed: o.reviewed
		, observer: o.observer
		, consumerSha256: o.consumerSha256
		, runnerSha256: o.runnerSha256
		, browser: browser(o.browser)
		, crossRuntime: {consumerSha256: x.consumerSha256,runnerSha256: x.runnerSha256,programSha256: x.programSha256,browser: browser(x.browser)}};
}
/**
 * Check the stock ownership application against its hosted results.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param row - Recorded observations for one author route.
 * @param hosted - Hosted producer metadata.
 * @param app - Installed application under review.
 */
export function checkStockZendOwnerApp(route,row,hosted,app)
{
	const mode=route.slice(route.indexOf("-")+1),method=hosted.reviewed?"reviewed":"ordinary";assert.equal(route,method+"-"+mode);
	assert.deepEqual([app.route,app.receipt,app.peerReceipt,app.observer],[route,hash(row.primary.receipt),hash(row.peer.receipt),hosted.observer]);
	hex(app.chromium);hex(app.node);assert.deepEqual(Object.keys(app.installs).sort(),["pair","primary"]);
	for(const kind of ["primary","pair"])
	{
		const r=app.installs[kind],components=[],apis=[];let runtime;
		for(const role of kind==="pair"?["primary","peer"]:["primary"])
		{
			const entries=Object.fromEntries(row[role].receipt.packages.map(p=>[p.role,p]));
			assert.deepEqual(Object.keys(entries).sort(),["api","component","runtime"]);components.push(entries.component);apis.push(entries.api);
			if(runtime)assert.deepEqual(entries.runtime,runtime);else runtime=entries.runtime;
		}
		const direct=pkgs=>Object.fromEntries(pkgs.map(p=>[p.name,p.version]));
		assert.deepEqual(r.npm.direct,direct(components));assert.deepEqual(r.composer.direct,direct(apis));
		assert.deepEqual(Object.keys(r.npm.packages).sort(),[...components.map(p=>p.name),runtime.name,"php-wasm"].sort());
		assert.deepEqual(r.npm.packages["php-wasm"],engine);
		for(const pkg of [...components,runtime])
		{
			const p=r.npm.packages[pkg.name];assert.deepEqual([p.version,p.archive,p.dependencies],[pkg.version,pkg.artifacts[0].sha256,pkg===runtime?{}:{[runtime.name]: runtime.version}]);
			assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);hex(p.files);
		}
		assert.deepEqual(Object.keys(r.composer.packages).sort(),[...apis.map(p=>p.name),"brick/math"].sort());
		assert.deepEqual(r.composer.packages["brick/math"],{version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"});
		for(const p of apis)
		{const d=r.composer.packages[p.name];assert.equal(d.version,p.version);assert.match(d.shasum,/^[a-f0-9]{40}$/u);}
	}
	const first=app.installs.primary,pair=app.installs.pair;
	for(const manager of ["npm","composer"])for(const [name,pkg] of Object.entries(first[manager].packages))assert.deepEqual(pair[manager].packages[name],pkg);
	const s=app.stages.installed;assert.equal(hash(s),app.stages.relocated);assert.deepEqual(s.calls,row.calls);
	const browser=(reference,executions)=>{
		assert.equal(executions.length,reference.observations.length);
		return {observations: reference.observations.map(({count,...b},i)=>{assert.equal(executions[i].length,count);return {...b,executions: executions[i]};})};
	};
	// Borrow only the known caller identities and scenario labels. Recompute behavior from local outputs.
	const x=hosted.crossRuntime,calls=zendOwnerCalls({...hosted
		, executions: s.node,browser: browser(hosted.browser,s.browser)
		, crossRuntime: {...x,executions: s.peerNode,browser: browser(x.browser,s.peerBrowser)}},mode);
	assert.deepEqual(calls,s.calls);
}
/**
 * Compare a retained ownership application with the historical control.
 *
 * @param packed - Decoded historical ownership receipt.
 * @param expected - Expected release or application observations.
 */
export function checkHistoricalZendOwnerApp(packed,expected)
{
	const {route,record: r,callers}=packed,o=zendOwnerOrigin;assert.ok(Object.hasOwn(expected.rows,route));
	assert.deepEqual([r.scope,r.product,r.origin,r.buildSha,r.report,r.engine,r.row],[
		"stock-installed-zend-owner",o.candidate
		, {run: o.run,job: o.job,attempt: 1,verifier: o.candidate,upload: o.upload,bytes: o.bytes,digest: "sha256:"+o.archive}
		, null,o.report,engine.archive,expected.rows[route]]);
	checkStockZendOwnerApp(route,r.row,callers,r.app);
}

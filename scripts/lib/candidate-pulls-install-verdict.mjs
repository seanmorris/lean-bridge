/** @file Judge exact repeated release bytes separately from successful offline resolution and cursor calls. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {pullsTrace} from "./candidate-zend-pulls-check.mjs";

const roles=["api","component","runtime"],routes=["ordinary-source","reviewed-ir"],passes=["a","b"];
const component="php-wasm-ledger",runtime="@lean-bridge/php-wasm-copied-runtime",api="lean-bridge/ledger";

/**
 * Match both author routes to trusted build receipts. A local pass is not independent producer evidence.
 *
 * @param reports - Reports from four distinct install directories.
 * @param trusted - Expected source revision and two receipt hashes per route.
 */
export function pullsInstallVerdict(reports,trusted)
{
	const ids=routes.flatMap(r=>passes.map(p=>p+"-"+r));assert.deepEqual(Object.keys(reports).sort(),ids.sort());
	const trace=sha256(canonicalJson(pullsTrace)),keys=["Node","Chromium"].flatMap(h=>["embedded","composer"].flatMap(m=>["startup","lazy"].flatMap(l=>[true,false].map(s=>[h,m,l,s].join("/"))))).sort();
	const blocked={};
	for(const route of routes)
	{
		const pair=passes.map(p=>reports[p+"-"+route]);
		for(const [i,r] of pair.entries())
		{
			assert.deepEqual([r.route,r.pass,r.packageSet],[route,passes[i],trusted.routes[route][passes[i]]]);
			assert.match(r.packageSet,/^[a-f0-9]{64}$/u);assert.match(r.extension,/^[a-f0-9]{64}$/u);
			assert.deepEqual(Object.keys(r.archives).sort(),roles);for(const h of Object.values(r.archives))assert.match(h,/^[a-f0-9]{64}$/u);
			assert.deepEqual(r.npm.direct,{[component]: "1.0.0"});
			const npm=r.npm.packages;assert.deepEqual(Object.keys(npm).sort(),[component,runtime,"php-wasm"].sort());
			assert.deepEqual([npm[component].sha256,npm[runtime].sha256,npm["php-wasm"].integrity,npm["php-wasm"].peer],[r.archives.component,r.archives.runtime,copiedEngineIntegrity,true]);
			assert.deepEqual(r.composer.direct,{[api]: "1.0.0"});assert.deepEqual(Object.keys(r.composer.packages).sort(),["brick/math",api]);
			assert.equal(r.composer.packages[api].version,"1.0.0");
			assert.deepEqual(Object.keys(r.runs).sort(),keys);assert.ok(Object.values(r.runs).every(k=>k===trace));
		}
		const [a,b]=pair,changed=roles.filter(k=>a.archives[k]!==b.archives[k]);
		if(a.extension!==b.extension)changed.push("extension");
		if(a.packageSet!==b.packageSet)changed.push("packageSet");
		if(changed.length)blocked[route]=changed;
	}
	for(const p of passes)assert.notEqual(reports[p+"-ordinary-source"].packageSet,reports[p+"-reviewed-ir"].packageSet);
	return {status: Object.keys(blocked).length?"blocked":"passed-local-check",changed: blocked,installedRuns: ids.length*keys.length,contributesInstalledRows: 0};
}

/**
 * Cross-check the new applications against the four original artifact identities before exposing a preflight result.
 *
 * @param read - Reader of verifier receipt bytes by basename.
 */
export function frozenPullsInstall(read)
{
	const baseline=read("zend-pulls-local"),raw=read("zend-pulls-named");
	assert.equal(sha256(baseline),"c2d3abd7680182507077d84841bb7fc755c8490fdcfd46e31a6d88460edb4073");
	assert.equal(sha256(raw),"8e0e9e3558614caa76bbf48c908802964506df99bb2e933fecef28fd176e6009");
	const prior=JSON.parse(baseline),r=JSON.parse(raw);
	assert.deepEqual([r.schemaVersion,r.revision,r.pins,r.clients,r.trace],[1,prior.candidate,sha256(baseline),prior.clients,pullsTrace]);
	const trusted={revision: prior.candidate,routes: {}};
	for(const route of routes)
	{
		trusted.routes[route]={};
		for(const old of prior.routes[route].builds)
		{
			trusted.routes[route][old.pass]=old.packageSet;const result=r.reports[old.pass+"-"+route];
			assert.deepEqual([result.archives,result.extension],[old.archives,old.extension]);
		}
	}
	const verdict=pullsInstallVerdict(r.reports,trusted);assert.deepEqual(r.verdict,verdict);
	return {receipt: "zend-pulls-named",...verdict};
}

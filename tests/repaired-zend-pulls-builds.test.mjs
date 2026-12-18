/** @file Verify the native PHP iterator builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {pullsReviewSha,pullsSource,pullsBinding} from "../scripts/lib/candidate-zend-pulls-check.mjs";
import {checkPullsCompiles,checkPullsDeployments,earlierZendPulls} from "../scripts/lib/repaired-zend-pulls-builds.mjs";
import {installedRepairedPulls,qualifyRepairedPulls} from "../scripts/lib/repaired-zend-pulls-installs.mjs";
import {pullsInstallVerdict} from "../scripts/lib/candidate-pulls-install-verdict.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {pullsRoutes} from "../scripts/lib/candidate-zend-pulls-project.mjs";
test("a repaired iterator requires matching archives, four distinct build invocations and all 64 lifecycle reports",async()=>{
	const old=await earlierZendPulls(),pins={revision: workshopPackageProduct,routes: old.pins.routes,captures: []};
	for(const route of Object.keys(pullsSource))
{
		const cfg=JSON.parse(await readFile(new URL("../tests/fixtures/php-wasm-sync-io/lean-bridge.exports.json",import.meta.url)));
		cfg.modules.push("Pulls");cfg.iterators=pullsRoutes.map(([a,b])=>({open: "Pulls."+a,next: "Pulls."+b,close: "Pulls.finish"}));
		if(route==="reviewed-ir")delete cfg.exports;else cfg.exports.push("Pulls.counts",...cfg.iterators.map(it=>it.open));
		for(const pass of ["a","b"])
{
			const v=old.reports[pass+"-"+route];pins.captures.push({
				product: pins.revision
				, route
				, pass
				, author: sha256(pass+route)
				, output: sha256(route+pass)
				, targets: ["php-wasm"]
				, cache: {policy: "off",directory: null}
				, config: sha256(canonicalJson(cfg))
				, tree: pullsSource[route]
				, binding: pullsBinding
				, review: route==="reviewed-ir"?pullsReviewSha:null
				, profile: "php-wasm-sync-io-v1"
				, packageSet: v.packageSet
				, archives: v.archives});
}
}
	const r={reports: old.reports,clients: old.clients,trace: old.trace,verdict: pullsInstallVerdict(old.reports,pins)};checkPullsDeployments(old,pins,r);
	for(const edit of [v=>v.captures.pop(),v=>v.captures[2].output=v.captures[0].author,v=>v.captures[1].cache.policy="use",v=>v.captures[3].review=null])
{
		const p=structuredClone(pins);edit(p);assert.throws(()=>checkPullsCompiles(old,p));
}
	for(const edit of [v=>delete v.reports["b-reviewed-ir"],v=>delete v.reports["a-ordinary-source"].runs["Chromium/composer/lazy/true"],v=>v.trace.closeTwice.pop()])
{
		const b=structuredClone(r);edit(b);assert.throws(()=>checkPullsDeployments(old,pins,b));
}
});
test("the exact repaired iterator packages must reproduce both distinct installed-app reports",async()=>{
	const read=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url)),old=await earlierZendPulls();
	const original=JSON.parse(await read("php-wasm-iterator-installs.json")),check=r=>qualifyRepairedPulls(old,r,new Set());
	assert.deepEqual(await installedRepairedPulls(read,new Set()),old.signatures);
	assert.throws(()=>check(old));assert.throws(()=>qualifyRepairedPulls(old,original,new Set(old.signatures)));
	for(const edit of [
		r=>r.localTools=r.hostedTools
		, r=>r.replayReceipt=r.hostedReceipt
		, r=>r.pins.captures[2].author=r.pins.captures[0].author

		, r=>delete r.reports["b-ordinary-source"].runs["Chromium/composer/lazy/true"]
		, r=>r.signatures.pop()]){
		const v=structuredClone(original);edit(v);assert.throws(()=>check(v));
		}
});

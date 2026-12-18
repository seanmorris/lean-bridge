/** @file Match Prices compiler observations to all eight PHP-Wasm builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkZendPriceBuilds,zendPriceControl,zendPriceRoutes} from "../../scripts/lib/repaired-zend-price-builds.mjs";
test("price compilation capture must match each real route and release, with eight separate build locations",async()=>{
	const ref=await zendPriceControl(),records=ref.groups.original.records;
	const captures=["first","second"].map(pass=>({pass
	, builds: zendPriceRoutes.map(route=>{
		const row=records[pass].rows[route],packs=Object.fromEntries(row.archives.map(a=>[a.role,{name: a.name,version: a.version,archive: {path: "archives/"+a.archive,bytes: a.bytes,sha256: a.sha256}}]));
		return {
			route
			, tree: row.tree
			, review: row.identity.reviewedSourceSha256
			, binding: row.identity.bindingIrSha256
			, runtime: row.runtime
			, receipt: row.receipt
			, packs
			, config: sha256(route)
			, cache: {policy: "off",directory: null}
			, author: sha256(pass+route+"author")
			, output: sha256(pass+route+"out")};
	})}));const check=c=>checkZendPriceBuilds(c,records,ref);assert.match(check(captures),/^[a-f0-9]{64}$/u);
	for(const edit of [
		c=>c[1].builds[0].author=c[0].builds[0].author
		, c=>c[0].builds[0].review=c[0].builds[1].review
		, c=>c[1].builds[0].cache.policy="use"
		, c=>c[0].builds[1].binding=c[0].builds[0].binding
		, c=>delete c[0].builds[0].packs.api
		, c=>c[1].builds[0].packs.runtime.archive.sha256="0".repeat(64),c=>c.pop()]){
		const bad=structuredClone(captures);edit(bad);assert.throws(()=>check(bad));
		}
});

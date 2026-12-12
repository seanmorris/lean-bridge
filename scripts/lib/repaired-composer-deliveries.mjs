/** @file Compare both original Composer releases and independently reinstalled PHP clients by author route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const routes=["ordinary-source","reviewed-ir"];
/**
 * Preserve changed package identities explicitly; require the same exercise and loaded runtime on both installs.
 *
 * @param prior - Complete archived earlier release, not an interchangeable row from another build.
 * @param slug - One of the six prepared packages.
 * @param current - Repaired receipts with observations from a new isolated install.
 */
export function compareComposerDeliveries(prior,slug,current)
{
	assert.equal(sha256(prior),"6432a6ca60374f5ef5476c80b9f337732c5291f1294dc4aca670e07f421ec036");
	const old=JSON.parse(prior).suites[slug];assert.ok(old);assert.equal(current.candidate,workshopPackageProduct);
	assert.deepEqual(current.positions,old.positions);assert.equal(current.source,old.source);
	assert.deepEqual(current.rows.map(r=>r.path),routes);assert.deepEqual(Object.keys(current.fresh).sort(),routes);
	const rows=routes.map((route,i)=>{
		const a=old.rows[i],b=current.rows[i],o=current.fresh[route],graph=current.installs[route];assert.equal(a.path,b.path);
		assert.deepEqual(o.direct,graph.direct);assert.deepEqual(o.resolved,graph.resolved);assert.equal(o.php,b.facts.php);
		assert.equal(graph.archive,b.archive.sha256);assert.deepEqual(o.observations.installed,o.observations.relocated);
		assert.deepEqual(Object.keys(o.observations.installed).sort(),["strict","weak"]);
		for(const [mode,res] of Object.entries(o.observations.installed))
		{
			assert.equal(res.checks,b.facts.counts[mode]);assert.match(res.publicResult,/^[a-f0-9]{64}$/u);
			assert.equal(Object.keys(res.libraries).length,4);assert.equal(res.libraries["native/linux-x64/libleanshared.so"],graph.runtime);
		}
		for(const k of ["sources","request","counts"])assert.deepEqual(a.facts[k],b.facts[k]);
		const project=(r,g)=>({...r.facts,archive: r.archive.sha256,graph: g,bindingIr: r.bindingIr,model: r.model,sourceTree: r.sourceTree,runtime: r.runtime,receipt: r.receipt});
		const x=project(a,old.installs[route]),y=project(b,graph);assert.deepEqual(Object.keys(x).sort(),Object.keys(y).sort());
		return {route,earlier: a.archive.sha256,repaired: b.archive.sha256,changed: Object.keys(x).filter(k=>canonicalJson(x[k])!==canonicalJson(y[k])).sort()};
	});
	return {earlierProduct: old.candidate,earlierUpload: old.hosted.upload,rows};
}

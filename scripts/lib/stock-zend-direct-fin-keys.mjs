/** @file Qualify direct Fin arguments/results only, with both uncached builds and independent named installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedScalarHostIr} from "../../tests/helpers/reviewed-scalar-host-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {portableFinReview} from "./candidate-direct-fin-portable.mjs";
import {zendFinTrees,zendFinExports,zendFinSettings,repairedZendFinSources} from "./candidate-zend-direct-fin.mjs";
import {zendDirectVerifier,zendDirectFinTrial} from "./candidate-zend-direct-fin-replay.mjs";
import {signatureSnapshots} from "./repaired-zend-signature-build.mjs";
import {checkStockZendSignatureResult} from "./stock-zend-signature-results.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),parent="f541cca88cb7878864124e6b9580a9c3e047b980bd21c13ec1d38ad7cafd2db9";
const routes=Object.keys(zendFinTrees),roles=["api","component","runtime"],verifier="2c193084a7da67c7c640ababb33fbee0992e04a1",scope="independent-php-wasm-direct-fin-installations";
const repairedUploads={
	"ordinary-source": {id: 16714299032,bytes: 2890246,zip: "sha256:ddec80520ad35acde6ec06654243b8a9bccec4ffe81da1032af9766afd2b612d"}
	, "reviewed-ir": {id: 16714538049,bytes: 2993147,zip: "sha256:b475d09aff0ee83c537153dcc317f5689fc1037a138cb176b8abfb19e1176c57"}
};
/**
 * Read and authenticate the PHP-Wasm Fin control.
 *
 * @param history - Original producer records before the repair.
 * @param raw - Bytes of the retained receipt.
 */
export function readStockZendFinControl(history,raw)
{
	assert.equal(hash(history),parent);const r=JSON.parse(raw);
	assert.deepEqual([r.product,r.verifier,r.scope,r.parent,r.hosted,r.uploads,r.comparison,r.log],[corpusCandidate,zendDirectVerifier,scope,parent,{run: history.hosted.run,job: history.hosted.job,attempt: history.hosted.attempt},history.hosted.uploads,history.comparison,history.log]);
	assert.deepEqual(Object.keys(r.records).sort(),routes);
	for(const [route,{stock,...record}] of Object.entries(r.records))
	{
		assert.deepEqual(record,history.routes[route]);checkStockZendSignatureResult("direct-fin",stock,record.packages.zend,record.originals[0]);
	}
	assert.equal(raw.toString(),canonicalJson(r));return r;
}
/**
 * Identify distinct Fin positions exercised by stock PHP-Wasm callers.
 *
 * @param history - Original producer records before the repair.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stockZendFinKeys(history,r,occupied)
{
	assert.equal(hash(history),parent);
	assert.deepEqual([r.product,r.verifier,r.scope,r.parent,r.hosted],[product,verifier,scope,parent,{run: 49204722654,job: 151370202382,attempt: 1}]);hex(r.log);
	for(const o of [r.records,r.uploads])assert.deepEqual(Object.keys(o).sort(),routes);
	const roots=new Set(),uploads=new Set(),components=new Set(),groups={},ids=[],review=reviewedScalarHostIr();assert.equal(hash(review),portableFinReview);
	for(const route of routes)
	{
		const {group: g,release: rel,packages,originals,stock}=r.records[route],p=packages.zend,old=history.routes[route],u=r.uploads[route],reviewed=route==="reviewed-ir";
		assert.deepEqual(u,repairedUploads[route]);uploads.add(u.id);
		assert.deepEqual([g.candidate,g.verifier,g.route,hash(g.sources),g.bounds,g.tools],[product,verifier,route,repairedZendFinSources(g.sources),old.group.bounds,p.tools]);
		assert.deepEqual([rel.sourceTree,p.declarations,p.coordinates,p.drivers],[zendFinTrees[route],old.packages.zend.declarations,old.packages.zend.coordinates,old.packages.zend.drivers]);
		for(const v of [rel.model,rel.binding,rel.receipt,p.fileSet,p.api,p.component,p.loader,p.runtime])hex(v);
		assert.equal(p.runtime,p.tools.runtime);assert.deepEqual(Object.keys(rel.archives).sort(),roles);assert.deepEqual(Object.keys(p.archives).sort(),roles);components.add(p.archives.component);
		const cfg={schemaVersion: 1,modules: ["NativeFin"],targets: zendFinSettings,...reviewed?{}:{exports: zendFinExports}};assert.equal(originals.length,2);
		const trials=originals.map((t,i)=>{
			const pass=["first","second"][i],c=t.capture,m=c.manifest;
			assert.deepEqual(c,{product,route,pass,targets: ["php-wasm"],cache: {policy: "off",directory: null},author: c.author,output: c.output,config: hash(cfg),review: reviewed?portableFinReview:null,model: rel.model,receipt: rel.receipt,manifest: m});
			for(const h of [c.author,c.output])
{hex(h);assert.ok(!roots.has(h));roots.add(h);}
			assert.deepEqual([m.schemaVersion,m.profile,m.packageSet,m.component,m.configurationSha256,m.bindingIrSha256,m.runtimeIdentity,m.reviewedBindingIrSha256??null,m.source],
				[1,"php-wasm-copied-v1","packages/php-wasm/php-wasm-package-set.json",review.component,hash(cfg),rel.binding,p.runtime,reviewed?hashBindingIr(review):null,{treeSha256: zendFinTrees[route],lakeSnapshotSha256: signatureSnapshots["direct-fin"][route],toolchain: "leanprover/lean4:v4.32.2"}]);
			assert.equal(m.packages.length,3);
			for(const role of roles)
{const a=rel.archives[role];assert.ok(a.bytes>0);hex(a.sha256);assert.equal(a.sha256,p.archives[role]);
				assert.deepEqual(m.packages.filter(x=>x.role===role),[{...a,...p.coordinates[role],role,archive: a.path.split("/").at(-1),ecosystem: role==="api"?"composer":"npm"}]);}
			return zendDirectFinTrial(t,route,pass,rel,packages);
		});
		assert.deepEqual(g.trials,trials);assert.notEqual(trials[0].original,trials[1].original);assert.equal(trials[0].semantic,trials[1].semantic);groups[route]=hash(g);
		checkStockZendSignatureResult("direct-fin",stock,p,originals[0]);
		for(const site of ["parameter","result"])
		{const k=["php-wasm","fin",route,site].join("/");assert.ok(!occupied.has(k));ids.push(k);}
	}
	assert.deepEqual([roots.size,uploads.size,components.size,hash(groups)],[8,2,2,r.comparison]);return ids;
}
/**
 * Check PHP-Wasm Fin receipts and return installed positions.
 *
 * @param history - Original producer records before the repair.
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedStockZendFin(history,raw,occupied)
{
	assert.equal(sha256(raw),"4dbf16de8789f1d154a409731f681a90f5e879cb06c3324113b68b02cd773b78");
	return stockZendFinKeys(JSON.parse(history),JSON.parse(raw),occupied);
}

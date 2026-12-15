/** @file Credit the 16 public positions only after validating both installed publications, not once per browser run. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addZendPriceCells} from "./candidate-zend-price-cells.mjs";
import {checkStockPriceApplications} from "./repaired-zend-price-applications.mjs";
import {checkZendPriceBuilds} from "./repaired-zend-price-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const currentOrigin=[workshopPackageProduct,"94b99564c11c0feac481cb774df11d9535414a2a",49055862942,150895653837,1,"success","e49734ae29fa6f8012951da87fa717d2e34d6d486201a1b35d9fcfe72e99aed7"];
const headers=["d9d8ac0b54c0e140b2d51a1b1ed548c7b52fc13e23a44641e99873448a1097d1","d819fb9a344a7a7455fb36597e8cc45980c155d6fa980412b51b65e59fb33ce4"];
/**
 * Match public price observations and restrict changed package bytes to the recorded metadata delta.
 *
 * @param old - Original producer records for the same author routes.
 * @param before - Stock application results before the repair.
 * @param p - Build and package records for the repaired release.
 * @param installs - Independent stock-client installation results.
 * @param delta - File-level comparison between original and repaired archives.
 */
export function checkRepairedPrices(old,before,p,installs,delta)
{
	assert.deepEqual([p.candidate,p.verifier,p.run,p.job,p.attempt,p.conclusion,p.log],currentOrigin);assert.equal(p.scope,"installed-zend-prices");
	checkStockPriceApplications(before,old);checkStockPriceApplications(installs,p);
	const {original,fields}=p.groups;checkZendPriceBuilds(original.captures,original.records,old);assert.deepEqual(original.records.first.rows,original.records.second.rows);
	for(const k of ["sources","programHash"])for(const stage of ["original","fields"])assert.deepEqual(p.groups[stage][k],old.groups[stage][k]);
	assert.deepEqual(original.tools,fields.tools);assert.equal(delta.scope,"zend-price-package-byte-comparison");
	assert.deepEqual(delta.uploads,[old,p].map((r,i)=>({run: r.run,id: r.pins.original.upload,bytes: r.pins.original.bytes,digest: r.pins.original.digest,comparison: r.pins.original.comparison,name: (i?"repaired":"candidate")+"-zend-prices-original-"+r.candidate+"-"+r.verifier})));
	for(const [route,key] of [["ordinary","ordinary-source"],["reviewed","reviewed-ir"]])
	{
		const prior=old.groups.original.records.first.rows[route],now=original.records.first.rows[route],a=old.packed[route],b=p.packed[route];
		for(const k of ["tree","identity","model","contract","runtime","observer","observations"])assert.deepEqual(now[k],prior[k],k);
		assert.deepEqual(fields.records[route].observations,old.groups.fields.records[route].observations);
		assert.deepEqual([a.libs,a.files,a.api,a.inventories.runtime],[b.libs,b.files,b.api,b.inventories.runtime]);
		assert.deepEqual(now.archives.find(x=>x.role==="runtime"),prior.archives.find(x=>x.role==="runtime"));
		const s=installs.routes[route],t=before.routes[route];assert.deepEqual([s.clients,s.node,s.chromium,s.stages],[t.clients,t.node,t.chromium,t.stages]);
		const ids=[a.component,b.component];assert.notEqual(...ids);
		const d=delta.rows[key];assert.deepEqual([d.api.unchanged,d.component.unchanged,d.runtime.unchanged,d.runtime.changed],[17,60,22,{}]);
		const changes=d.component.changed;
		assert.deepEqual(Object.keys(changes).sort(),["compiled/artifacts.json","compiled/php-wasm-component.json","index.mjs","package.json"]);
		assert.deepEqual(changes["compiled/php-wasm-component.json"],{pair: ids,diffs: {"/phpHeadersSha256": headers}});
		assert.deepEqual(changes["compiled/artifacts.json"].diffs,{"/files/php-wasm-component.json/sha256": ids});
		assert.deepEqual(changes["package.json"].diffs,{"/leanBridge/componentIdentity": ids});assert.match(changes["index.mjs"].normalized,/^[a-f0-9]{64}$/u);
		assert.deepEqual(Object.keys(d.api.changed).sort(),["composer.json","lean-bridge/compiled-package.json"]);
		assert.deepEqual(d.api.changed["composer.json"].diffs,{"/extra/lean-bridge/componentIdentity": ids});assert.deepEqual(d.api.changed["lean-bridge/compiled-package.json"].diffs,{"/identity": ids});
	}
}
/**
 * Authenticate the PHP-Wasm price receipts and count each public position once.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param occupied - Positions already credited by other release receipts.
 */
export async function installedZendPricePositions(bytes,occupied)
{
	const installPin="ff1ab8f052f5af075227e1fbf65cdf07b1b428bc639f7a5ed7cf1ce0d767a47a";
	const evidence=async(file,sum)=>{const b=await bytes(file);assert.equal(sha256(b),sum);const x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x));return x;};
	const old=await bytes("../candidate-226b7fe8/zend-prices.json"),ref=await bytes("../candidate-226b7fe8/managed-fields.json"),ledger=JSON.parse(await bytes("../candidate-226b7fe8/ledger.json"));
	const positions=new Map();assert.equal(addZendPriceCells(positions,ledger,k=>({"zend-prices": old,"managed-fields": ref}[k])),16);
	const [before,p,d,installs]=await Promise.all([["zend-prices-install-control.json","e73674f10353333a215e621f0392cea0e44fedd25900a29d120f95958f7bd205"],["zend-prices-producer.json","e8bc5e6e2154dfe345cb291fcc14608914391bb9917607922de325a270433909"],["zend-prices-package-delta.json","29fc43ddf9e8095affd7bce784ca94027a7dda97055ec6e4cb7af49eddabe468"],["zend-prices-installs.json",installPin]].map(([file,sum])=>evidence(file,sum)));
	checkRepairedPrices(JSON.parse(old),before,p,installs,d);for(const k of positions.keys())assert.ok(!occupied.has(k),k);return [...positions.keys()];
}

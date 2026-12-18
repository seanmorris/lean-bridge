/** @file Join the independently replayed public sites, both cold producers and the installed Node/Chromium applications. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {ownedPhpWasmAllPositions} from "./candidate-owned-php-wasm-positions.mjs";
import {compareZendOwnerBuilds,zendOwnerBuildControl,zendOwnerOrigin} from "./repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp,checkStockZendOwnerApp,unpackZendOwnerStock,zendOwnerStockControls} from "./stock-zend-owner-evidence.mjs";
import {installedZendOwnerPackageLocks,matchZendOwnerPackageLocks,originalZendOwnerLocks} from "./stock-zend-owner-locks.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {compareZendOwnerSites} from "./zend-owner-sites.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=s=>assert.match(s,/^[0-9a-f]{64}$/u);
const file=n=>readFile(new URL("../../docs/evidence/"+n,import.meta.url));
export const zendOwnerSitesPin="169859fc95658033645f02c02da8e226752c4ee8d6eeb14b8fe24461adf99b37";
/**
 * Verify the installed ownership package and its original call sites.
 *
 * @param p - Record of the repaired package build.
 * @param sites - Public call sites exercised by the client.
 * @param old - Original package record for the same author routes.
 */
export async function checkStockZendOwnerDelivery(p,sites,old)
{
	assert.equal(hash(sites),zendOwnerSitesPin);
	const {route,record: r}=p,pin=zendOwnerStockControls[route];assert.ok(pin);
	const prior=unpackZendOwnerStock(await file("package-repair-f3376a0/zend-owner-stock-"+route+".json.gz"),pin);
	assert.deepEqual([p.scope,p.prior,p.sites,r.scope,r.product,r.origin,r.buildSha,r.report,r.engine],
		["repaired-stock-zend-owner-delivery",pin,zendOwnerSitesPin,"stock-installed-zend-owner",workshopPackageProduct,sites.origin,sites.comparison,sites.accepted.producer.reportSha256,prior.record.engine]);
	assert.equal(r.app.route,route);assert.deepEqual(r.row.calls,old.rows[route].calls);
	checkHistoricalZendOwnerApp(prior,old);assert.equal(hash(installedZendOwnerPackageLocks(prior.record.app)),originalZendOwnerLocks[route]);
	checkStockZendOwnerApp(route,r.row,p.callers,r.app);matchZendOwnerPackageLocks(r.app,p.locks);assert.deepEqual(installedZendOwnerPackageLocks(r.app),p.locks);
	const app=r.app,control=prior.record.app;
	assert.deepEqual([app.node,app.chromium,app.observer,app.stages.installed.calls],[control.node,control.chromium,control.observer,control.stages.installed.calls]);
	for(const [a,b,names] of [[p.callers,prior.callers,["consumerSha256","runnerSha256","observer","reviewed"]]
		, [p.callers.crossRuntime,prior.callers.crossRuntime,["consumerSha256","runnerSha256","programSha256"]]]){
		for(const k of names)assert.deepEqual(a[k],b[k]);
		}
}
/**
 * Validate both ownership deliveries and collect distinct positions.
 *
 * @param sites - Public call sites exercised by the client.
 * @param packets - Retained ownership deliveries for both routes.
 * @param origin - Verified producer and upload identities.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function qualifyStockZendOwnerDeliveries(sites,packets,origin,occupied)
{
	assert.equal(hash(origin),"2d036bb058839c9ab0f046aa61d9fa8ac20a1ab77f5c71b7d6a6c9892400b2d3","unrecognized ownership handoff, runtime-restore log or runner");
	assert.deepEqual([origin.run,origin.job,origin.attempt,origin.verifier],[49092726266,151012691831,1,"a6b5d248d71534a4cee457434256fd92533b1dc2"]);
	assert.ok(Number.isSafeInteger(origin.upload)&&origin.upload>0&&Number.isSafeInteger(origin.bytes)&&origin.bytes>0&&origin.bytes<=160*1024**2);
	assert.match(origin.digest,/^sha256:[0-9a-f]{64}$/u);hex(origin.log);assert.notEqual(origin.upload,zendOwnerOrigin.upload);
	const baseline=await Promise.all(["","-shapes","-proof"].map(s=>file("candidate-226b7fe8/owned-php-wasm"+s+".json")));
	const ids=ownedPhpWasmAllPositions(...baseline,zendOwnerOrigin),[accepted,shapes,proof]=baseline.map(b=>JSON.parse(b)),old=await zendOwnerBuildControl();
	const routes=Object.keys(zendOwnerStockControls).sort();assert.deepEqual(packets.map(p=>p.route).sort(),routes);
	const rows=Object.fromEntries(packets.map(p=>[p.route,p.record.row]));
	compareZendOwnerBuilds(old.rows,rows);compareZendOwnerSites({accepted,shapes,proof},sites,rows);
	const product=workshopPackageProduct,producer=sites.accepted.producer;
	assert.deepEqual([sites.accepted.scope,sites.accepted.schemaVersion,producer.kind,producer.schemaVersion,producer.lane],
		["php-wasm-owned-checked-records",1,"owned-checked-record-hosted-replay",1,"php-wasm"]);
	assert.deepEqual([sites.scope,sites.product,sites.origin,sites.accepted.candidate,sites.accepted.hosted,producer.producerCommit,producer.tests],
		["replayed-zend-owner-sites",product,origin,product,origin,product,5]);
	const report=producer.reportSha256,tap=producer.acceptanceLogSha256;hex(report);hex(tap);
	const comparison=hash({scope: "repaired-installed-zend-owned-records",product,verifier: origin.verifier,report,tap,rows});
	assert.equal(sites.comparison,comparison);
	for(const p of packets)await checkStockZendOwnerDelivery(p,sites,old);
	assert.equal(new Set(ids).size,24);for(const id of ids)assert.ok(!occupied.has(id),"PHP-Wasm ownership position already credited: "+id);
	return ids;
}

/**
 * Read the immutable delivery index independently of the archives it covers.
 * Validate the exact compressed inputs, then rederive all installed positions.
 *
 * @param read - Read a named file from the retained repair evidence.
 * @param occupied - Installed positions already credited to other packages.
 */
export async function retainedZendOwnerDeliveries(read,occupied)
{
	const raw=await read("zend-owner-stock-index.json");
	assert.equal(sha256(raw),"1938ed38518a86764aef300af23fecb277f5dbe2f3d992c9391d93076cd2158b","Changed ownership index");
	const index=JSON.parse(raw),routes=Object.keys(zendOwnerStockControls).sort();
	assert.equal(index.scope,"stock-installed-zend-owner-index");
	assert.deepEqual(Object.keys(index.deliveries).sort(),routes);
	const sites=await read("zend-owner-repaired-sites.json");
	assert.equal(sha256(sites),index.sites);
	const packets=[];
	for(const route of routes)
	{
		const bytes=await read("zend-owner-delivery-"+route+".json.gz");
		const packet=unpackZendOwnerStock(bytes,index.deliveries[route]);
		assert.equal(packet.route,route);
		packets.push(packet);
	}
	const positions=await qualifyStockZendOwnerDeliveries(JSON.parse(sites),packets,index.origin,occupied);
	assert.deepEqual(positions,index.positions);
	return {packets,positions};
}

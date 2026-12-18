/** @file Match both independently installed lockfiles to the authenticated job's actual package bytes. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {compareZendOwnerBuilds,summarizeZendOwners,zendOwnerBuildControl,zendOwnerOrigin} from "./lib/repaired-zend-owner-builds.mjs";
import {checkHistoricalZendOwnerApp,checkStockZendOwnerApp,unpackZendOwnerStock,zendOwnerCallerInputs,zendOwnerStockControls} from "./lib/stock-zend-owner-evidence.mjs";
import {installedZendOwnerPackageLocks,matchZendOwnerPackageLocks,originalZendOwnerLocks,zendOwnerPackageLocks} from "./lib/stock-zend-owner-locks.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendOwnerUpload} from "./lib/zend-owner-upload.mjs";
import {compareZendOwnerSites} from "./lib/zend-owner-sites.mjs";

const [mode,...arg]=process.argv.slice(2),repair=mode==="--repair";
assert.ok(repair?[3,4].includes(arg.length):mode==="--control"&&[1,2].includes(arg.length),
	"Expected --control ORIGINAL_ZIP [ROUTE] or --repair STOCK_DIR SITES_JSON NEW_OUTPUT_DIR [ROUTE]");
const saved=repair?process.env.LEAN_BRIDGE_ZEND_OWNER_ZIP:await realpath(arg[0]),selected=arg[repair?3:1];
const old=await zendOwnerBuildControl(),routes=selected?[selected]:Object.keys(repair?old.rows:zendOwnerStockControls);
assert.ok(routes.every(r=>Object.hasOwn(zendOwnerStockControls,r)),"Missing pinned independent control for requested route");
const hash=x=>sha256(canonicalJson(x)),canonical=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const reference=file=>new URL("../docs/evidence/"+file,import.meta.url);
const originalSites={};for(const [key,suffix,pin] of [["accepted","",zendOwnerOrigin.receipt],["shapes","-shapes",zendOwnerOrigin.shapes],["proof","-proof",zendOwnerOrigin.proof]])
{
	const v=await canonical(reference("candidate-226b7fe8/owned-php-wasm"+suffix+".json"));assert.equal(hash(v),pin);originalSites[key]=v;
}
const suppliedSites=repair?await canonical(arg[1]):null;
const {a,h}=zendOwnerUpload(repair,String(suppliedSites?.origin.run),String(suppliedSites?.origin.job));
await withBoundedCandidateArchive(a,saved??null,160,async root=>{
	const base=join(root,"owned-checked-record-php-wasm"),doc=await canonical(join(base,"packages.json")),rows=summarizeZendOwners(doc,repair);
	let sites,comparison;
	if(repair)
{
		compareZendOwnerBuilds(old.rows,rows);
		comparison=await canonical(join(base,"repair-comparison.json"));assert.deepEqual(comparison,{scope: "repaired-installed-zend-owned-records"
			, product: workshopPackageProduct
			, verifier: h.verifier
			, report: hash(doc)
			, tap: sha256(await readFile(join(root,"zend-owners.tap")))
			, rows});
		sites=suppliedSites;
		assert.deepEqual([sites.scope,sites.product,sites.origin,sites.comparison,sites.accepted.hosted,sites.accepted.producer.acceptanceLogSha256],
			["replayed-zend-owner-sites",workshopPackageProduct,h,hash(comparison),h,comparison.tap]);
		assert.deepEqual([sites.accepted.candidate,sites.accepted.producer.producerCommit,sites.accepted.producer.reportSha256],[workshopPackageProduct,workshopPackageProduct,comparison.report]);
		compareZendOwnerSites(originalSites,sites,rows);
}else
{
		assert.deepEqual(rows,old.rows);assert.equal(hash(doc),zendOwnerOrigin.report);
}
	for(const route of routes)
{
		const prior=unpackZendOwnerStock(await readFile(reference("package-repair-f3376a0/zend-owner-stock-"+route+".json.gz")),zendOwnerStockControls[route]);
		checkHistoricalZendOwnerApp(prior,old);
		const originalLocks=installedZendOwnerPackageLocks(prior.record.app);
		if(repair)assert.equal(hash(originalLocks),originalZendOwnerLocks[route]);
		const [author,...suffix]=route.split("-"),group=doc.reports.find(x=>x.mode===suffix.join("-"));
		const callers=zendOwnerCallerInputs(group.observations.find(x=>x.reviewed===(author==="reviewed")));
		const locks=await zendOwnerPackageLocks(base,route,rows[route]);
		if(!repair)
{assert.deepEqual(callers,prior.callers);assert.deepEqual(locks,originalLocks);matchZendOwnerPackageLocks(prior.record.app,locks);console.log("Verified original installed locks",route,hash(locks));continue;}
		const record=await canonical(join(arg[0],route+".json"));
		assert.deepEqual([record.scope,record.product,record.origin,record.buildSha,record.report,record.engine,record.row],
			["stock-installed-zend-owner",workshopPackageProduct,h,hash(comparison),hash(doc),prior.record.engine,rows[route]]);
		checkStockZendOwnerApp(route,record.row,callers,record.app);
		matchZendOwnerPackageLocks(record.app,locks);
		const live=record.app,control=prior.record.app;
		assert.deepEqual([live.node,live.chromium,live.observer,live.stages.installed.calls],[control.node,control.chromium,control.observer,control.stages.installed.calls]);
		const packed={scope: "repaired-stock-zend-owner-delivery",route,prior: zendOwnerStockControls[route],sites: hash(sites),callers,locks,record};
		const raw=gzipSync(canonicalJson(packed),{level: 9});assert.deepEqual(unpackZendOwnerStock(raw,sha256(raw)),packed);
		await writeFile(join(arg[2],"zend-owner-delivery-"+route+".json.gz"),raw,{flag: "wx"});console.log("Verified repaired install",route,sha256(raw));
}
});

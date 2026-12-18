/** @file Inventory the installed WIT calls, separately from changes in this release's SDK payload. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {witRoutes} from "./successor-wit-fixtures.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedWitProducer="996426c606102fde976c7c60c580e777c9ce58d0";
export const repairedWitRun=48984723247;
export const repairedWitJobs={"wit-callables": 150665454063,"wit-compounds": 150665454330,"wit-structured-callables": 150665454345,"wit-collections": 150665454370};
const uploads={
	"wit-callables": [16620962888,121412478,"sha256:4bee153eb4b95fe5d573839a9beb6269dcf267c4855b13be66a3f557ac6b520a","8cd8598ef4aaa75ad46bf7f00d2062030439ff608b294357bf8e755ee6e56848"]
	, "wit-collections": [16622380393,123183038,"sha256:f9deae9e6e1d466cb0fe619e1505dfbe335493bcb29c4dbc05fba40517e8c52a","03446b853b75236957ada1ead7fb3bcd7ebc3c43f2226cb5206406075dc19da5"]
	, "wit-compounds": [16621029706,124140466,"sha256:66a937b6dc9b1318cb5a262e3e128d5ebaa27e79d2200eb5083bc38645585670","fce0825683e657bbdc7dbda9ce879a3f16b70113c1e39b3eebf09247cc048ef6"]
	, "wit-structured-callables": [16621406865,122360856,"sha256:f9a7c089f83c1190a1e1e02c711afe16eff6258fd4cc41617de8a8f76ba547d2","2d21e4dc52f124040ab8a123fa268a4a57021d4e54788fa774b9e7006842831f"]
};
export const witSdkParents={
	"wit-callables": ["7597167edfddddb86c32203e52aeb4475df373f66b803de85f8c158a74dc14cd","666f8df796a7f307e83618c0cb5551723a8446ac16593bfff84ad9b7c1e03ce3"]
	, "wit-collections": ["da033d3625f1b8d3df3e36fa06ddcf880c28c75106230ac267a666383a13b4ad","6f62d43e5dcea57cc9fc1a8cbe32cf9e1e10f4b7e9498848febf744a0ebd5fb7"]
	, "wit-compounds": ["242fb811330e6a6c0888a3b92f8887e19facb341349f6b558557ec5fa015df05","1df31852ed313424b0e4d17931ca460f361776667a4a6cd126b52cade0f2b8f5"]
	, "wit-structured-callables": ["5bb56e2d8092e005986eee1ea6280609aceaece4bb9d2d795ed36ae5c58ae981","c4b10b94c2c7989c4e4231bf9553151d816ab97c243709ae17ea50e087d7092e"]
};
const hash=v=>sha256(canonicalJson(v)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Compare a fresh package-only execution with the independently authenticated earlier SDK.
 *
 * @param suite - One of the four immutable installed acceptance programs.
 * @param raw - Exact earlier receipt bytes.
 * @param r - New installation receipt with locally repeated library selections and application results.
 * @param historical - Compare an original replay control without treating it as new qualification.
 */
export function compareWitReinstall(suite,raw,r,historical=false)
{
	assert.equal(sha256(raw),witSdkParents[suite][0]);const old=JSON.parse(raw);
	assert.equal(r.suite,suite);assert.equal(r.fresh.suite,suite);assert.deepEqual(r.observedPositions,old.observedPositions);
	const {fresh,scope,...base}=r;
	if(historical)
	{assert.equal(scope,"historical-wit-install-control");assert.deepEqual(base,old);}
	else
	{
		assert.deepEqual([scope,r.product,r.verifier,r.inputs,r.hosted.attempt],["reinstalled-wit-sdk",workshopPackageProduct,repairedWitProducer,witSdkParents[suite][1],1]);
		assert.deepEqual([r.hosted.run,r.hosted.job],[repairedWitRun,repairedWitJobs[suite]]);
		assert.deepEqual([r.hosted.upload,r.hosted.bytes,r.hosted.digest,r.log],uploads[suite]);
		for(const key of ["run","job","upload","bytes"])assert.ok(Number.isSafeInteger(r.hosted[key])&&r.hosted[key]>0);
		assert.notEqual(r.hosted.upload,old.hosted.upload);assert.match(r.hosted.digest,/^sha256:[a-f0-9]{64}$/u);hex(r.log);
		for(const h of [r.comparison,r.deployment,r.taps.first,r.taps.second])hex(h);
	}
	assert.deepEqual(fresh.rows.map(x=>x.route),witRoutes);assert.match(fresh.host.libc,/^glibc 2\.\d+$/u);
	assert.ok(fresh.host.cc&&fresh.host.pkgConfig);const deliveries=[];
	for(const [i,f] of fresh.rows.entries())
	{
		const a=old.routes[f.route],b=r.routes[f.route],other=r.routes[witRoutes[1-i]];
		assert.deepEqual([b.route,b.source,b.caller,b.observation,b.checks],[a.route,a.source,a.caller,a.observation,a.checks]);
		assert.deepEqual([f.archive,f.caller,f.decoy],[b.archive.sha256,b.caller,other.archive.sha256]);assert.notEqual(f.archive,f.decoy);hex(f.binary);
		assert.deepEqual(f.stages.map(s=>s.stage),["installed","relocated","reoccupied"]);
		assert.deepEqual(Object.keys(b.libraries).sort(),Object.keys(a.libraries).sort());assert.equal(Object.keys(b.libraries).length,6);
		for(const h of [b.runtime,b.receipt,b.binding,b.model,...Object.values(b.libraries),...Object.values(b.binaries)])hex(h);
		for(const s of f.stages)assert.deepEqual([s.selected,hash(s.observed),s.observed.checks],[b.libraries,b.observation,b.checks]);
		deliveries.push({route: b.route,earlier: a.archive.sha256,repaired: b.archive.sha256,changed: ["archive","binding","model","receipt","runtime","libraries"].filter(k=>hash(a[k])!==hash(b[k])).sort()});
	}
	return deliveries;
}

/**
 * Count only the positions exercised by the four authenticated SDKs and their independent C applications.
 *
 * @param previous - Original earlier receipt bytes, indexed by suite.
 * @param bundle - Repaired hosted and independent deployment records.
 */
export function repairedWitInventory(previous,bundle)
{
	assert.equal(bundle.scope,"four-suite-repaired-wit-sdk");
	const suites=Object.keys(witSdkParents).sort(),positions=new Set();assert.deepEqual(Object.keys(previous).sort(),suites);assert.deepEqual(Object.keys(bundle.suites).sort(),suites);
	for(const suite of suites)
	{
		const r=bundle.suites[suite];assert.deepEqual(r.deliveries,compareWitReinstall(suite,previous[suite],r,false));
		for(const p of r.observedPositions)positions.add(p);
	}
	const ids=[...positions].sort();assert.equal(ids.length,264);assert.deepEqual(bundle.positions,ids);return ids;
}

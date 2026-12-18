/** @file Rust's two synchronous iterator sites require exact cold builds and independent named stock installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {dialsRoutes} from "./candidate-dials.mjs";
import {rustDialsProducer} from "./candidate-rust-dials-archive.mjs";
import {rustDialsOriginal,rustDialsOriginalHash} from "./rust-dials-original.mjs";
import {rustDialsPins,checkRustDialsCapture} from "./repaired-rust-dials.mjs";
import {checkStockRustDials,compareStockRustDials} from "./stock-rust-dials.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const rustDialsScope="independent-installed-rust-synchronous-iterators";
export const repairedRustDialsProducer={verifier: "b5a3a7d4b09fc562350335b066254ee6ccefe7cf",run: 49232294067,job: 151458799688};
export const repairedRustDialsUploads={
	"ordinary-source": {id: 16725422755,bytes: 52736718,digest: "sha256:1f55d42977b117b1cfc701509b4a328b46c047b54727e4039ee945a3ae3af46b"}
	, "reviewed-ir": {id: 16725861737,bytes: 52736934,digest: "sha256:510683e4e33a722d6155a90e6c6dd19dda9fc87a6c1fb18b43237930d3eca8a2"}
};
/**
 * Join both complete reopened crates and the archived compiler interface to the unchanged original release.
 *
 * @param row - Read compiler data, reopened namespace and independent stock execution.
 * @param route - Independently selected author route.
 * @param sources - Pinned original caller inventory.
 * @param repaired - Whether this row also contains the actual repaired compiler manifest.
 */
function checkInstalled(row,route,sources,repaired)
{
	const {data: d,opened}=row,pin=rustDialsPins[route],s=rustDialsOriginal().routes[route].trials[0].semantic;keys(d,["configuration","receipt","ir","elaboration",...repaired?["manifest"]:[]]);keys(opened,["facts","files"]);
	assert.deepEqual([hash(d.configuration),hash(d.receipt),hash(d.ir),hash(d.elaboration),hash(opened)],[pin.config,pin.receipt,rustDialsPins.review,pin.elaboration,pin.opened]);assert.deepEqual(d.receipt.packages,Object.values(s.packages));assert.deepEqual(opened.facts.crates.pair,s.packages);
	checkStockRustDials(row.stock,opened,sources,route,d.receipt);
}
/**
 * Validate the authenticated historical handoffs and independently repeated stock executions without repaired case credit.
 *
 * @param r - Complete original control receipt.
 */
export function checkRustDialsControl(r)
{
	const old=rustDialsOriginal();keys(r,["schemaVersion","scope","product","verifier","sources","provenance","registry","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rustDialsScope,corpusCandidate,rustDialsProducer.verifier]);assert.equal(hash(r.sources),rustDialsPins.controlSources);keys(r.records,dialsRoutes);assert.equal(hash(r.registry),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");
	assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: rustDialsOriginalHash,hosted: {run: rustDialsProducer.run,job: rustDialsProducer.job,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.hosted.uploads});
	for(const route of dialsRoutes)
	{
		const row=r.records[route];keys(row,["original","data","opened","stock"]);assert.deepEqual(row.original,old.routes[route]);checkInstalled(row,route,r.sources,false);
	}return r;
}
/**
 * Require every real compiler capture and both actual relocated programs before returning two signature cases.
 *
 * @param control - Complete independently executed original stock acceptance.
 * @param r - Complete repaired compiler, namespace and stock acceptance.
 * @param occupied - Already credited installed matrix sites.
 */
export function rustDialsCases(control,r,occupied)
{
	checkRustDialsControl(control);const p=repairedRustDialsProducer;keys(r,["schemaVersion","scope","product","verifier","sources","provenance","registry","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rustDialsScope,product,p.verifier]);assert.equal(hash(r.sources),rustDialsPins.sources);keys(r.records,dialsRoutes);assert.equal(hash(r.registry),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");
	const origin=r.provenance;keys(origin,["kind","hosted","log","comparison","uploads"]);assert.deepEqual([origin.kind,origin.hosted,origin.uploads],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1},repairedRustDialsUploads]);hex(origin.log);hex(origin.comparison);const roots=new Set(),groups={},cases=[];
	assert.deepEqual([origin.log,origin.comparison],["82d43881bd6d1999baae6523ecda8989722f767d278bef6b707f9cc35e97690d","0fb17beb52faae1f1e893e1268829b91adf4497d890cbce14cab467674b03a8e"]);
	for(const route of dialsRoutes)
	{
		const row=r.records[route],{group,trials,data,opened,stock}=row;keys(row,["group","trials","data","opened","stock"]);assert.equal(trials.length,2);assert.deepEqual(trials.map(t=>[t.capture.route,t.capture.pass]),["first","second"].map(pass=>[route,pass]));assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);
		for(const t of trials)
		{keys(t,["capture","data"]);checkRustDialsCapture(t.capture,t.data,roots);}
		assert.deepEqual(group,{product,verifier: p.verifier,route,sources: r.sources,registry: hash(r.registry),trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});groups[route]=hash(group);assert.deepEqual(opened,control.records[route].opened);checkInstalled(row,route,r.sources,true);compareStockRustDials(control.records[route].stock,stock);
		const key="rust/iterator/"+route+"/signature";assert.ok(!occupied.has(key),"already counted: "+key);cases.push(key);
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);return cases;
}
/**
 * Admit only the actual separately executed original and repaired Cargo acceptance receipts.
 *
 * @param control - Canonical original stock receipt bytes.
 * @param raw - Canonical repaired stock receipt bytes.
 * @param occupied - Installed matrix sites already credited elsewhere.
 */
export function installedRustDialsCases(control,raw,occupied)
{
	assert.equal(sha256(control),"b215d1bbe7a1edb7ff175f0bb141f251de267c42e3d48ee96007a5b8f5a3f94f");assert.equal(sha256(raw),"2da273914ead1a652a859e93fea9ca08c5ca723f05ed52ee6d09394d456c51fd");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return rustDialsCases(c,r,occupied);
}

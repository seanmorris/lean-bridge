/** @file Direct Rust IO requires the original full Journal contract, four real builds and both relocated stock programs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {ioProducer} from "./candidate-native-io-origin.mjs";
import {rustJournalOriginal,rustJournalOriginalHash,rustJournalRoutes,rustJournalRoute} from "./rust-journal-original.mjs";
import {rustJournalReview} from "./rust-journal-contract.mjs";
import {rustJournalPins,checkRustJournalCapture} from "./repaired-rust-journal.mjs";
import {checkStockRustJournal,compareStockRustJournal} from "./stock-rust-journal.mjs";
const hash=v=>sha256(canonicalJson(v)),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort()),openedPins={"ordinary-source": "1d28151721c1f86a4cbe6d2609b13b394e8c3367ccb15f152f70e0e5276c1ae6","reviewed-ir": "ee84286174d9ab70e5b097f5a9db6b564f15457080330f68ca18e687ce9af578"};
export const rustJournalScope="independent-installed-rust-direct-io";
export const repairedRustJournalProducer={verifier: "f2a8c05281c2e3c9d324dd95f3759c6a78729896",run: 49241778967,job: 151489789744};
export const repairedRustJournalUploads={
	"ordinary-source": {
		"id": 16729737999
		, "bytes": 52729086
		, "digest": "sha256:c6fe156bddb4e12292766761293f7ae0d6569ddd26bf35efaa0a7fa1fa6122df"
	}
	, "reviewed-ir": {
		"id": 16729083456
		, "bytes": 52729521
		, "digest": "sha256:5dcbdaf1f68df36c9fd952db10faa910d30766c8f437ba6ac2fc87134bd869a7"
	}
};
/**
 * Validate the unchanged original input inventory and the separately authored boundary probe.
 *
 * @param sources - Actual file inventory.
 * @param repaired - Whether the shared C/C++ path helper contains its inspected repair.
 */
function checkSources(sources,repaired)
{
	const {["verifier:observations.rs"]: boundary,...base}=sources;assert.equal(boundary,"0bef07096a596aba6598f843803cfc0ef8455772f2f4d74ce8e674e3429c36d6");assert.equal(hash(base),repaired?rustJournalPins.sources:rustJournalPins.controlSources);
}
/**
 * Join complete actual crate inventories and the independent archived review to the original release.
 *
 * @param row - Actual compiler data, complete reopened namespace and stock execution.
 * @param route - Independently selected author route.
 * @param sources - Pinned caller inventory.
 * @param repaired - Whether this row contains a captured repaired compiler manifest.
 */
function checkInstalled(row,route,sources,repaired)
{
	const {data: d,opened}=row,pin=rustJournalPins[route],old=rustJournalOriginal(),r=old.routes.find(r=>r.route===rustJournalRoute(route));keys(d,["configuration","configurationSource","receipt","ir","elaboration",...repaired?["manifest"]:[]]);keys(opened,["facts","files"]);
	assert.deepEqual([hash(d.configuration),d.configurationSource,hash(d.receipt),hash(d.ir),hash(d.elaboration),hash(opened)],[rustJournalPins.config,rustJournalPins.configurationSource,pin.receipt,rustJournalReview,pin.elaboration,openedPins[route]]);assert.deepEqual(d.receipt.packages.flatMap(p=>p.artifacts),r.artifacts);assert.deepEqual(opened.facts.crates.pair.component.artifacts,[r.artifacts[0]]);checkStockRustJournal(row.stock,opened,sources,d.receipt);
}
/**
 * Historical controls must actually execute both programs at both placements, without repaired credit.
 *
 * @param r - Complete canonical original control.
 */
export function checkRustJournalControl(r)
{
	const old=rustJournalOriginal(),p=ioProducer("journal-rust");keys(r,["schemaVersion","scope","product","verifier","sources","provenance","registry","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rustJournalScope,corpusCandidate,p.verifier]);checkSources(r.sources,false);keys(r.records,rustJournalRoutes);assert.equal(hash(r.registry),"afe1c797be9c88992f01504abc61824dbbbfd37cfb1a3d367411df0d4b45279c");
	assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: rustJournalOriginalHash,hosted: {run: p.run,job: p.job,attempt: 1},log: old.log,comparison: old.comparison,upload: {id: old.hosted.upload,bytes: old.hosted.bytes,digest: old.hosted.digest}});
	for(const route of rustJournalRoutes)
	{
		const row=r.records[route];keys(row,["original","data","opened","stock"]);assert.deepEqual(row.original,old.routes.find(r=>r.route===rustJournalRoute(route)));checkInstalled(row,route,r.sources,false);
	}return r;
}
/**
 * Require real cold compiler captures and every actual public execution before qualifying two IO signatures.
 *
 * @param control - Independently executed original stock acceptance.
 * @param r - Actual repaired compiler, archive and stock acceptance.
 * @param occupied - Already credited matrix sites.
 */
export function rustJournalCases(control,r,occupied)
{
	checkRustJournalControl(control);const p=repairedRustJournalProducer;keys(r,["schemaVersion","scope","product","verifier","sources","provenance","registry","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rustJournalScope,product,p.verifier]);checkSources(r.sources,true);keys(r.records,rustJournalRoutes);assert.deepEqual(r.registry,control.registry);assert.deepEqual(r.provenance,{kind: "authenticated-repaired-producer",hosted: {run: p.run,job: p.job,attempt: 1},log: "956f0f764e0500398a7072f1cace97d515341ecfaa14f3b10557ba7960584963",comparison: "7ea2618a5397009cfe560b55692424e328c64d2e60e400f0fa0968754a0b6948",uploads: repairedRustJournalUploads});const roots=new Set(),groups={},cases=[];
	for(const route of rustJournalRoutes)
	{
		const row=r.records[route],{group,trials,data,opened,stock}=row;keys(row,["group","trials","data","opened","stock"]);assert.equal(trials.length,2);assert.deepEqual(trials.map(t=>[t.capture.route,t.capture.pass]),["first","second"].map(pass=>[route,pass]));assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);for(const t of trials)
		{keys(t,["capture","data"]);checkRustJournalCapture(t.capture,t.data,roots);}
		assert.deepEqual(group,{product,verifier: p.verifier,route,sources: r.sources,registry: hash(r.registry),trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});groups[route]=hash(group);assert.deepEqual(opened,control.records[route].opened);checkInstalled(row,route,r.sources,true);compareStockRustJournal(control.records[route].stock,stock);
		const key="rust/io/"+route+"/signature";assert.ok(!occupied.has(key),"already counted: "+key);cases.push(key);
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),r.provenance.comparison);return cases;
}
/**
 * Admit only the two actually completed stock acceptance receipts.
 *
 * @param control - Canonical historical stock receipt bytes.
 * @param raw - Canonical repaired stock receipt bytes.
 * @param occupied - Already credited installed matrix sites.
 */
export function installedRustJournalCases(control,raw,occupied)
{
	assert.equal(sha256(control),"0677a77ea923a7c8574ca3252540d92bfbef2e270f452a298fbf6cfd87f61be4");assert.equal(sha256(raw),"4cd0ae44fcaf9c45790b1bfd71732bdcc83aa24113c35937c0ce43cc092c2d81");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return rustJournalCases(c,r,occupied);
}

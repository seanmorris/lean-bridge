/** @file Native PHP iterator sites require actual cold compiler captures and source-free relocated installs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {dialsRoutes} from "./candidate-dials.mjs";
import {phpImmediateKeys} from "./candidate-php-immediate-cells.mjs";
import {phpDialsProducer} from "./candidate-php-dials-archive.mjs";
import {phpDialsPins,checkPhpDialsCapture} from "./repaired-php-dials.mjs";
import {checkStockPhpDials} from "./stock-php-dials.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const repairedPhpDialsProducer={verifier: "922d686b18a43aa907f542b7aabb81d66f157e87",run: 49217018676,job: 151409704549};
export const repairedPhpDialsUploads={
	"ordinary-source": {id: 16719770967,bytes: 51400903,digest: "sha256:dd61889ca55c49c9ca5bcea7e7dd05301a5dbac88c876af833ee079e4eb8571f"}
	, "reviewed-ir": {id: 16719885418,bytes: 51401153,digest: "sha256:e959635b52d0ebb1e2681498d389a90887ad37aaf1b89ac43ab98e4401de187c"}
};
export const phpDialsScope="independent-installed-native-php-synchronous-iterators";
/** Load and validate the complete historical acceptance before using it as a control. */
export function phpDialsOriginal()
{
	const b=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/php-immediate.json",import.meta.url));assert.equal(sha256(b),"d74d3590c3fabe64ebcf4609a271bfb376ffd7d7d79f67d491c1cd7e17d8073d");
	const old=JSON.parse(b);assert.equal(b.toString(),canonicalJson(old));assert.equal(phpImmediateKeys(old).length,2);return old;
}
/**
 * Bind every close/shutdown/error/recovery observation to the unchanged public PHP callers.
 *
 * @param row - Recorded observations for one author route.
 * @param sources - Source identities for the downstream application.
 */
function checkInstalled(row,sources)
{
	const inputs={client: readFileSync(new URL("../../tests/fixtures/native-immediate-cursor/consumer.php",import.meta.url)),boundary: readFileSync(new URL("../../tests/fixtures/candidate-php-immediate/observations.php",import.meta.url))};
	assert.equal(sha256(inputs.client),sources["tests/fixtures/native-immediate-cursor/consumer.php"]);assert.equal(sha256(inputs.boundary),sources["verifier:observations.php"]);
	for(const h of Object.values(row.opened.libraries))hex(h);assert.equal(Object.keys(row.opened.libraries).length,3);checkStockPhpDials(row.stock,row.opened,inputs);
}
/**
 * Validate a real historical install without assigning repaired-product case credit.
 *
 * @param r - Installation evidence for the selected release.
 */
export function checkPhpDialsControl(r)
{
	const old=phpDialsOriginal();assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,phpDialsScope,corpusCandidate,phpDialsProducer.verifier]);
	assert.equal(hash(r.sources),phpDialsPins.controlSources);assert.deepEqual(Object.keys(r.records).sort(),dialsRoutes);
	assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: hash(old),hosted: {run: phpDialsProducer.run,job: phpDialsProducer.job,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.hosted.uploads});
	for(const route of dialsRoutes)
	{
		const row=r.records[route],pin=phpDialsPins[route],s=old.routes[route].trials[0].semantic;
		assert.deepEqual(row.original,old.routes[route]);assert.deepEqual(row.opened.package,s.package);
		assert.deepEqual(Object.keys(row.opened).sort(),["dist","inner","libraries","package","publicApi"]);
		assert.deepEqual([row.opened.inner,row.opened.publicApi,row.opened.dist],[s.install.inner,s.install.publicApi,s.install.resolved[1].shasum]);
		assert.deepEqual([hash(row.data.configuration),hash(row.data.receipt),hash(row.data.ir),hash(row.data.elaboration)],[pin.config,pin.receipt,phpDialsPins.review,pin.elaboration]);
		assert.deepEqual(Object.keys(row.data).sort(),["configuration","elaboration","ir","receipt"]);checkInstalled(row,r.sources);
	}
	return r;
}
/**
 * Validate the exact repaired producer and all four compiler invocations before yielding two signature sites.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function phpDialsCases(control,r,occupied)
{
	checkPhpDialsControl(control);const p=repairedPhpDialsProducer;
	assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,phpDialsScope,product,p.verifier]);assert.equal(hash(r.sources),phpDialsPins.sources);
	assert.deepEqual(Object.keys(r.records).sort(),dialsRoutes);const origin=r.provenance;
	assert.deepEqual([origin.kind,origin.hosted],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1}]);hex(origin.log);
	assert.deepEqual(origin.uploads,repairedPhpDialsUploads);assert.equal(new Set(Object.values(origin.uploads).map(a=>a.id)).size,2);
	const roots=new Set(),groups={},keys=[];
	for(const route of dialsRoutes)
	{
		const row=r.records[route],{group,trials,data,opened,stock}=row;assert.deepEqual(Object.keys(row).sort(),["data","group","opened","stock","trials"]);
		assert.equal(trials.length,2);assert.deepEqual(trials.map(t=>[t.capture.route,t.capture.pass]),["first","second"].map(pass=>[route,pass]));
		assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);for(const t of trials)checkPhpDialsCapture(t.capture,t.data,roots);
		assert.deepEqual(group,{product,verifier: p.verifier,route,sources: r.sources,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});groups[route]=hash(group);
		const upload=origin.uploads[route];assert.ok(Number.isSafeInteger(upload.id)&&upload.id>0&&upload.bytes>0&&upload.bytes<=192*2**20);assert.match(upload.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.deepEqual(opened,control.records[route].opened);checkInstalled(row,r.sources);assert.deepEqual(stock,control.records[route].stock);
		const key="php-native/iterator/"+route+"/signature";assert.ok(!occupied.has(key),"already counted: "+key);keys.push(key);
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);return keys;
}
/**
 * Admit only the independently executed control and repaired receipts, not a producer's green status alone.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedPhpDialsCases(control,raw,occupied)
{
	assert.equal(sha256(control),"364d1a4157bf95d51b47a429518cb4a55e2fe3bd3804df7524934695a89c7d6c");
	assert.equal(sha256(raw),"a70c94a80e9d909b0aaeb48e738cc16d4f633ea242754ec5e50ee702e53f3a0f");
	const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return phpDialsCases(c,r,occupied);
}

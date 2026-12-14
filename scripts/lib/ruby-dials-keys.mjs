/** @file Ruby's two synchronous iterator sites require exact cold builds and independent named stock installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {dialsRoutes} from "./candidate-dials.mjs";
import {rubyDialsProducer} from "./candidate-dials-replay.mjs";
import {rubyDialsOriginal,rubyDialsOriginalHash} from "./ruby-dials-original.mjs";
import {rubyDialsPins,checkRubyDialsCapture} from "./repaired-ruby-dials.mjs";
import {checkStockRubyDials} from "./stock-ruby-dials.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),keys=(v,w)=>assert.deepEqual(Object.keys(v).sort(),[...w].sort());
export const rubyDialsScope="independent-installed-ruby-synchronous-iterators";
export const repairedRubyDialsProducer={verifier: "5432346a4c9bf7fa60515f4cbfb119f6fb24fcef",run: 49228886685,job: 151447854194};
export const repairedRubyDialsUploads={
	"ordinary-source": {id: 16724431575,bytes: 50138361,digest: "sha256:70bc3aaad50181d542f10992a4a456138177295c76d5ee2742fe2319c1ec2b93"}
	, "reviewed-ir": {id: 16724084225,bytes: 50138569,digest: "sha256:91697bf04c48b655b60a021694b868f0677783dfc63190e16545788731fabbac"}
};
/**
 * Join an entire reopened gem and the archived compiler interface to the unchanged original release.
 *
 * @param row - Read compiler data, reopened namespace and independent stock execution.
 * @param route - Independently selected author route.
 * @param sources - Pinned original caller inventory.
 * @param repaired - Whether this row also contains the actual repaired compiler manifest.
 */
function checkInstalled(row,route,sources,repaired)
{
	const {data: d,opened}=row,pin=rubyDialsPins[route],s=rubyDialsOriginal().routes[route].trials[0].semantic;keys(d,["configuration","receipt","ir","elaboration",...repaired?["manifest"]:[]]);keys(opened,["facts","files"]);
	assert.deepEqual([hash(d.configuration),hash(d.receipt),hash(d.ir),hash(d.elaboration),hash(opened)],[pin.config,pin.receipt,rubyDialsPins.review,pin.elaboration,pin.opened]);assert.deepEqual(d.receipt.packages,[s.package]);assert.deepEqual(opened.facts.package,s.package);
	checkStockRubyDials(row.stock,opened,sources);
}
/**
 * Validate the authenticated historical handoffs and independently repeated stock executions without repaired case credit.
 *
 * @param r - Complete original control receipt.
 */
export function checkRubyDialsControl(r)
{
	const old=rubyDialsOriginal();keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rubyDialsScope,corpusCandidate,rubyDialsProducer.verifier]);assert.equal(hash(r.sources),rubyDialsPins.controlSources);keys(r.records,dialsRoutes);
	assert.deepEqual(r.provenance,{kind: "authenticated-historical-control",acceptance: rubyDialsOriginalHash,hosted: {run: rubyDialsProducer.run,job: rubyDialsProducer.job,attempt: 1},log: old.log,comparison: old.comparison,uploads: old.hosted.uploads});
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
export function rubyDialsCases(control,r,occupied)
{
	checkRubyDialsControl(control);const p=repairedRubyDialsProducer;keys(r,["schemaVersion","scope","product","verifier","sources","provenance","records"]);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,rubyDialsScope,product,p.verifier]);assert.equal(hash(r.sources),rubyDialsPins.sources);keys(r.records,dialsRoutes);
	const origin=r.provenance;keys(origin,["kind","hosted","log","comparison","uploads"]);assert.deepEqual([origin.kind,origin.hosted,origin.uploads],["authenticated-repaired-producer",{run: p.run,job: p.job,attempt: 1},repairedRubyDialsUploads]);hex(origin.log);hex(origin.comparison);const roots=new Set(),groups={},cases=[];
	assert.deepEqual([origin.log,origin.comparison],["b6003eddf959b50cea2dbff590737d9baf7d51841739c336356d7c0a6789159c","3cec194ef61220609ac26b735b88d3f1ae5bf4827f12e668d62ca105248dd554"]);
	for(const route of dialsRoutes)
	{
		const row=r.records[route],{group,trials,data,opened,stock}=row;keys(row,["group","trials","data","opened","stock"]);assert.equal(trials.length,2);assert.deepEqual(trials.map(t=>[t.capture.route,t.capture.pass]),["first","second"].map(pass=>[route,pass]));assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);
		for(const t of trials)
		{keys(t,["capture","data"]);checkRubyDialsCapture(t.capture,t.data,roots);}
		assert.deepEqual(group,{product,verifier: p.verifier,route,sources: r.sources,trials: trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)}))});groups[route]=hash(group);assert.deepEqual(opened,control.records[route].opened);checkInstalled(row,route,r.sources,true);assert.deepEqual(stock,control.records[route].stock);
		const key="ruby/iterator/"+route+"/signature";assert.ok(!occupied.has(key),"already counted: "+key);cases.push(key);
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison);return cases;
}
/**
 * Admit only the completed separately executed historical and repaired stock receipts.
 *
 * @param control - Canonical original stock acceptance bytes.
 * @param raw - Canonical repaired stock acceptance bytes.
 * @param occupied - Installed matrix sites already credited elsewhere.
 */
export function installedRubyDialsCases(control,raw,occupied)
{
	assert.equal(sha256(control),"ff9a783e0244e84ba5673eddd93062b518a086f96c1e40d5eb60364549d64900");assert.equal(sha256(raw),"3ec73aacd8e5f65d10474887584a203bab7040346b503ba90c0645d7dd565912");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return rubyDialsCases(c,r,occupied);
}

/** @file A packet field earns one cell per source route, not one per PHP execution environment. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "../../tests/helpers/native-alias-fixture.mjs";
import {phpVariantReviewedIr} from "../../tests/helpers/php-variant-fixture.mjs";
import {phpWasmAliasConsumer,phpWasmAliasRequest,phpWasmAliasSettings} from "../../tests/helpers/php-wasm-alias-fixture.mjs";
import {phpWasmVariantConsumer,phpWasmVariantRequest,phpWasmVariantSettings} from "../../tests/helpers/php-wasm-variant-fixture.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";
import {zendPacketMembers} from "./candidate-zend-packet-fields.mjs";
import {zendPacketProducerFor} from "./candidate-zend-packet-origin.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {successorPhpWasmOrigin} from "./successor-php-wasm-origin.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),pos=v=>assert.ok(Number.isSafeInteger(v)&&v>0);
/**
 * Identify the fields exercised by the exact package pair on each author route.
 *
 * @param r - Receipt reconstructed from the original archive.
 * @param id - Alias or variant suite.
 * @param [successor] - Independently selected successor lane; absent for frozen receipts.
 */
export function zendPacketKeys(r,id,successor)
{
	assert.ok(["aliases","variants"].includes(id));const alias=id==="aliases",suite="php-wasm-"+id;
	const repair=successor?.tag==="repaired-php-wasm-corpus";
	if(successor)assert.deepEqual(successor,successorPhpWasmOrigin(suite,successor.run,successor.job,repair));
	const {run,job,verifier}=successor??zendPacketProducerFor(id),product=successor?.artifactProduct??corpusCandidate;
	const [s,caller,request,review]=alias?[phpWasmAliasSettings,phpWasmAliasConsumer,phpWasmAliasRequest,nativeAliasReviewedIr()]:[phpWasmVariantSettings,phpWasmVariantConsumer,phpWasmVariantRequest,phpVariantReviewedIr()];
	assert.deepEqual([r.schemaVersion,r.scope,r.suite,r.candidate,r.verifier],[1,(repair?"repaired-":successor?"successor-":"")+"installed-php-wasm-packet-fields",suite,product,verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[run,job,1]);assert.ok((successor?["success"]:["success","failure"]).includes(r.hosted.conclusion));
	pos(r.hosted.upload);pos(r.hosted.bytes);assert.ok(r.hosted.bytes<=240*2**20);assert.match(r.hosted.digest,/^sha256:[a-f0-9]{64}$/u);hex(r.log);
	assert.equal(r.test,alias?"dfb1c49ee035a80443e4e5d3893b4fdb9a5966882656b506a1217892d815762c":"224f2585957b3974c8e45898df043745f9fc105ce3113fbf12df2f2cd3483f1c");
	assert.equal(r.source,sha256(caller("weak","ordinary-source")));assert.equal(r.comparison,hash({candidate: product,verifier,suite,test: r.test,rows: r.rows}));
	assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);for(const v of Object.values(r.originals))
	{hex(v.report);hex(v.tap);}
	const routes=["ordinary-source","reviewed-ir"],roles=["api","component","runtime"],keys=[],components=new Set(),receipts=new Set();
	assert.deepEqual(r.rows.map(row=>row.path),routes);assert.deepEqual(Object.keys(r.packages).sort(),routes);
	for(const row of r.rows)
	{
		const route=row.path,p=r.packages[route],facts=row.packet,installed=row.installed,t=p.tools;
		for(const v of [row.model,row.binding,row.sourceTree,row.set,row.receipt,row.runtime,p.fileSet,p.component,p.loader,p.api,t.lock,t.nodeSha,t.chromium,installed.observations])hex(v);
		assert.match(t.node,/^v22\./u);assert.deepEqual(p.drivers,phpWasmDriverHashes);assert.deepEqual(facts.drivers,p.drivers);
		assert.deepEqual([row.runtime,p.runtime,installed.component,installed.loader,facts.node,facts.browser],[t.runtime,t.runtime,p.component,p.loader,t.nodeSha,t.chromium]);assert.match(installed.browserVersion,/^\d+\.\d+\.\d+\.\d+$/u);
		assert.deepEqual(p.coordinates,{api: s.composer,component: s.npm,runtime: {name: "@lean-bridge/php-wasm-copied-runtime",version: "0.0.0-copied1."+p.loader}});
		assert.deepEqual([...p.declarations].sort(),review.declarations.map(d=>d.id).sort());assert.deepEqual(row.packages.map(v=>v.role).sort(),roles);
		for(const pkg of row.packages)
		{
			const k=pkg.role;assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.ecosystem,pkg.runtimeIdentity],[p.coordinates[k].name,p.coordinates[k].version,"php-wasm",k==="api"?"composer":"npm",t.runtime]);
			assert.equal(pkg.artifacts.length,1);const [a]=pkg.artifacts;hex(a.sha256);pos(a.bytes);assert.match(a.path,/^packages\/php-wasm\/archives\/[\w@.+-]+\.(?:zip|tgz)$/u);assert.equal(a.sha256,p.archives[k]);
			assert.match(p.locks[k],k==="api"?/^[a-f0-9]{40}$/u:/^sha512-[A-Za-z0-9+/]{86}==$/u);
		}
		assert.deepEqual(installed.libraries,p.libs);assert.equal(Object.keys(p.libs).length,2);for(const lib of Object.values(p.libs))
		{hex(lib.sha256);pos(lib.bytes);}
		assert.deepEqual(row.calls.map(c=>c.slice(0,4).join("/")).sort(),zendFinTuples);
		assert.ok(installed.checks>(alias?5000:20000));for(const c of row.calls)
		{assert.equal(c.length,5);assert.equal(c[4],installed.checks);}
		for(const mode of ["weak","strict"])
		{const text=caller(mode,route);assert.equal(facts.sources[mode],sha256(text));assert.deepEqual(facts.members,zendPacketMembers(suite,review,text));}
		for(const k of ["embedded","composer"])assert.equal(facts.requests[k],sha256(request(k)));
		for(const x of facts.members)keys.push(["php-wasm",x.shape,route,"field"].join("/"));receipts.add(row.receipt);components.add(p.archives.component);
	}
	assert.deepEqual([receipts.size,components.size],[2,2]);return keys;
}
const accepted={
	aliases: ["zendPacketAliases","9ec492337a69ca82ffe3f2b4c37e3e3e0ab5c5a70a3ae67dc6ef47c1ea26409b"]
	, variants: ["zendPacketVariants","55b65d5862fcbadf31fd485833122683f63928166e1d2ff27c73859cf55f7055"]
};
/**
 * Apply the immutable frozen ledger pins, independent of newer hosted runs.
 *
 * @param exact - Verified frozen matrix cells.
 * @param ledger - Frozen evidence ledger.
 * @param read - Receipt file reader.
 */
export function addZendPacketCells(exact,ledger,read)
{
	return addPinnedSuiteCells(exact,ledger,read,{accepted,prefix: "zend-packet-",keys: zendPacketKeys});
}

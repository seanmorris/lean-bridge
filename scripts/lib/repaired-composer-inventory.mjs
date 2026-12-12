/** @file Join the six repaired Composer uploads only after validating both author routes and fresh PHP calls. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {composerInputPins} from "./repaired-composer-inputs.mjs";
import {compareComposerDeliveries} from "./repaired-composer-deliveries.mjs";
import {nativePhpCorpusLane} from "./successor-native-php-corpus.mjs";
import {composerUploads,nativePhpInventory} from "./successor-native-php-inventory.mjs";

/**
 * Each receipt was written only after replaying the original ZIP. Reject mixed jobs,
 * missing suites, repeated uploads, changed callers or disagreement about the installed runtime.
 *
 * @param prior - Exact six-suite bundle used for the earlier release.
 * @param suites - The repaired receipts, by original suite name.
 */
export function repairedComposerInventory(prior,suites)
{
	assert.equal(sha256(prior),"6432a6ca60374f5ef5476c80b9f337732c5291f1294dc4aca670e07f421ec036");
	const earlier=JSON.parse(prior),expected=nativePhpInventory(earlier.suites);assert.deepEqual(expected,earlier.positions);
	assert.deepEqual(Object.keys(suites).sort(),Object.keys(composerUploads).sort());
	const positions=new Set(),logs=new Set(),uploads=new Set(),runtime=new Set();
	for(const [slug,r] of Object.entries(suites))
	{
		const old=earlier.suites[slug],lane=nativePhpCorpusLane("php-"+slug,r.run,r.job,true);
		assert.deepEqual([r.schemaVersion,r.scope,r.suite,r.candidate,r.verifier,r.inputs,r.test],[1,lane.scope,lane.only,lane.artifactProduct,lane.verifier,composerInputPins[slug],old.test]);
		const h=r.hosted;assert.deepEqual([h.attempt,h.conclusion],[1,"success"]);assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.ok(Number.isSafeInteger(h.bytes)&&h.bytes>0&&h.bytes<=lane.maxMiB*2**20);
		assert.ok(Number.isSafeInteger(h.upload)&&h.upload>0&&!Object.values(composerUploads).includes(h.upload));uploads.add(h.upload);
		assert.match(r.log,/^[a-f0-9]{64}$/u);logs.add(r.log);assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);
		for(const o of Object.values(r.originals))for(const k of ["tap","report"])assert.match(o[k],/^[a-f0-9]{64}$/u);
		assert.equal(r.comparison,sha256(canonicalJson({candidate: r.candidate,verifier: r.verifier,suite: r.suite,test: r.test,rows: r.rows})));
		assert.deepEqual(r.deliveries,compareComposerDeliveries(prior,slug,r));for(const p of r.positions)positions.add(p);
		for(const row of r.rows)
		{
			const route=row.path,graph=r.installs[route],previous=old.installs[route];
			assert.deepEqual(graph.direct,previous.direct);assert.deepEqual(graph.resolved,previous.resolved);
			runtime.add(graph.runtime);assert.match(graph.runtime,/^[a-f0-9]{64}$/u);
			assert.equal(row.archive.sha256,graph.archive);assert.notEqual(r.rows[0].receipt,r.rows[1].receipt);
		}
	}
	assert.deepEqual([uploads.size,logs.size,runtime.size],[6,1,1]);const ids=[...positions].sort();assert.deepEqual(ids,expected);return ids;
}

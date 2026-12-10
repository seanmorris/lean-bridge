/** @file Credit the two installed WIT guest-owned record fields; parameter and callback positions require their own witnesses. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {meterLane,meterReports,meterUpload} from "./candidate-wit-meters-replay.mjs";

const evidence="wit-meters",routes=["ordinary","peer","reviewed"],hex=/^[0-9a-f]{64}$/u;
const local="602dc668bce17bf5091cfc9f7c3971f83c82e3c53e1d644cb23c8ed10b34c380";
const pin={sha256: "d7d4085675bdb749d1525b1a6ddacfcdcbdf1f72e1599f04850a14c2c773f733",voComment: 6400};
/**
 * Cross-check source identities and ABI, executions, route-specific archives and exact CI origin.
 *
 * @param r - Independent replay of original hosted archives.
 * @param baseline - Pinned client and historical author-route definitions.
 */
export function witMeterKeys(r,baseline)
{
	const {log,...origin}=r.origin;assert.match(log,hex);
	assert.deepEqual(origin,{run: meterLane.run,job: meterLane.job,attempt: 1,upload: meterUpload.id,digest: meterUpload.digest,bytes: meterUpload.size_in_bytes});
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.profile],
		[1,"hosted-wit-guest-owned-record-fields",corpusCandidate,meterLane.verifier,"native-wit-object-io-v1"]);
	assert.deepEqual([r.tools.run,r.tools.attempt,r.tools.candidate,r.tools.verifier,r.tools.sdk],
		[String(meterLane.run),"1",corpusCandidate,meterLane.verifier,baseline.toolchain.sdk]);
	assert.deepEqual(r.independent,{installedExecutions: 6,reprojectedArchives: 3,report: sha256(canonicalJson(r.client))});
	meterReports(r.author,r.author,r.client,r.client,baseline);
	assert.deepEqual(Object.keys(r.routes).sort(),routes);
	for(const route of routes)
	{
		const p=r.routes[route],a=r.author.rows[route],q=r.client.packages[route];
		for(const k of ["receipt","archive","api","inner","runtime","tree","domainLibrary"])assert.match(p[k],hex);
		assert.deepEqual([p.tree,p.receipt,p.archive,p.hostDomain,p.runtime,p.domainLibrary,p.members],
			[a.tree,a.receipt,a.archive,q.hostDomain,r.routes.peer.runtime,r.routes.peer.domainLibrary,route==="reviewed"?24:23]);
	}
	for(const key of ["tree","receipt","archive","api","inner"])assert.equal(new Set(routes.map(n=>r.routes[n][key])).size,3);
	return ["ordinary-source","reviewed-ir"].map(route=>"wit-wasi/host-object/"+route+"/field");
}

/**
 * Pin both records, reject duplicate cells before crediting either source route.
 *
 * @param exact - Map of previously credited cases.
 * @param ledger - Frozen release evidence ledger.
 * @param read - Evidence file reader, keyed by basename.
 */
export function addWitMeterCells(exact,ledger,read)
{
	if(!ledger.witMeterFields)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.witMeterFields,pin);
	const verified=(id,h)=>{
		const bytes=read(id),v=JSON.parse(bytes);
		assert.equal(sha256(bytes),h,id);return v;
	};
	const replay=verified(evidence,pin.sha256),baseline=verified(evidence+"-local",local);
	assert.equal(sha256(canonicalJson(replay)),pin.sha256);
	const keys=witMeterKeys(replay,baseline);
	for(const key of keys)assert.ok(!exact.has(key),key);
	for(const key of keys)exact.set(key,{evidence,voComment: pin.voComment});
	return keys.length;
}

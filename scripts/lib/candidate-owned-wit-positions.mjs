/** @file Two source-free WIT installations must reproduce the actual packages for all four routes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const routes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
const hash=/^[a-f0-9]{64}$/u;
/**
 * Authenticate a WIT ownership receipt before decoding it.
 *
 * @param raw - Bytes of the retained receipt.
 * @param digest - Expected digest of the receipt.
 */
function parse(raw,digest)
{
	assert.match(digest,hash);assert.equal(sha256(raw),digest);
	const value=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(value));return value;
}

/**
 * Match the installed WIT positions to their producer receipts.
 *
 * @param pins - Required producer and archive identities.
 * @param receipts - Verified package receipts.
 * @param comparison - Digest of the verified comparison.
 */
export function ownedWitPositions(pins,receipts,comparison)
{
	const {candidate,builds}=pins,r=parse(comparison,pins.comparison);
	assert.equal(builds.length,2);assert.equal(receipts.length,2);
	assert.deepEqual([r.schemaVersion,r.candidate,r.scope,r.status],[1,candidate,"wit-owned-checked-records-clean-builds","identical"]);
	assert.equal(r.builds.length,2);assert.deepEqual(r.routes.map(x=>x.route),routes);
	for(const key of ["runId","jobId","runner","artifactId","acceptanceSha256"])
		assert.notEqual(r.builds[0][key],r.builds[1][key],"Not independent builds: "+key);
	const seen=[];
	for(const [i,pin] of builds.entries())
	{
		const a=parse(receipts[i],pin.acceptance), h=a.hosted,artifact=h.artifact, p=a.producer;
		assert.deepEqual([a.schemaVersion,a.candidate,a.scope,p.lane,p.producerCommit,p.tests,p.kind],
			[1,candidate,"wit-owned-checked-records","wit",candidate,6,"owned-checked-record-hosted-replay"]);
		assert.deepEqual([h.repository,h.event,h.workflow,h.job.name,h.job.runnerGroup],
			["seanmorris/lean-bridge","workflow_dispatch",".github/workflows/owned-checked-record-managed.yml","Owned checked records in wit packages","GitHub Actions"]);
		assert.deepEqual([h.runId,h.job.id,h.runAttempt,artifact.id,artifact.bytes,artifact.name,artifact.sha256,artifact.apiDigest],
			[pin.run,pin.job,1,pin.upload,pin.bytes,"owned-checked-record-managed-wit-"+candidate,pin.zip,"sha256:"+pin.zip]);
		assert.match(pin.zip,hash);assert.ok([pin.run,pin.job,pin.upload,pin.bytes].every(v=>Number.isSafeInteger(v)&&v>0));
		assert.deepEqual(r.builds[i],{runId: pin.run,jobId: pin.job,attempt: 1,runner: h.job.runnerName,artifactId: pin.upload,zipSha256: pin.zip,acceptanceSha256: pin.acceptance});
		assert.deepEqual(p.routes.map(v=>v.route),routes);
		for(const [n,row] of p.routes.entries())
		{
			const cmp=r.routes[n],route=routes[n],full=route.endsWith("-full"),checks=full?928:14, name="owned-checked-records"+(full?"":"-result-only");
			assert.deepEqual([row.path,row.archives,row.packages,row.checks],["evidence/wit/"+route+"/handoff",1,[{ecosystem: "wit-wasi",target: "wit-wasi",name,version: "1.0.0"}],{"wit-wasi": checks}]);
			assert.deepEqual([cmp.differences,cmp.receiptSha256,cmp.checks,cmp.archives.length],[[],row.receiptSha256,checks,1]);
			const [pkg]=cmp.archives;assert.deepEqual([pkg.bytes,pkg.path],[row.archiveBytes,"archives/"+name+"-1.0.0-wit-wasi.tar.gz"]);
			assert.ok(Number.isSafeInteger(pkg.bytes)&&pkg.bytes>0);assert.match(pkg.sha256,hash);assert.match(cmp.receiptSha256,hash);
		}
		seen.push(p.routes);
	}
	assert.deepEqual(seen[0],seen[1]);assert.equal(new Set(r.routes.map(v=>v.receiptSha256)).size,4);
	return ["ordinary-source","reviewed-ir"].flatMap(path=>["parameter","result","field","callback-parameter","callback-result"].map(pos=>["wit-wasi","checked-record",path,pos].join("/")));
}

/**
 * The two WIT dispatches are the only eligible producers for this release's exact gate.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addOwnedWitCells(exact,ledger,read)
{
	const entry=ledger.ownedWit;if(!entry)return 0;
	const {pins,voComment}=entry;
	assert.equal(ledger.candidate,"226b7fe8db2bfef130b0587bcfabd9b218e1f759");assert.equal(pins.candidate,ledger.candidate);
	assert.deepEqual(pins.builds.map(b=>[b.run,b.job]),[[48199231377,147946938077],[48201821241,147955784482]]);
	assert.equal(pins.builds[0].acceptance,"3004e935ef21f302a1489e7727164f19d321aec9561e6b798317ba370ce38f41");
	assert.ok(Number.isSafeInteger(voComment)&&voComment>0);
	const name="owned-wit-comparison",keys=ownedWitPositions(pins,[read("owned-wit-first"),read("owned-wit-second")],read(name));
	for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment});return keys.length;
}

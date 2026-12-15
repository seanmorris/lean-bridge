/** @file Count public copied fields once per installed host and author route, never per validation run. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { collectionHosts } from "./candidate-installed-collections.mjs";
import { installedFieldLane } from "./candidate-installed-fields-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const fields=[...Object.values(primitiveFields),"array","record"],paths=["ordinary-source","reviewed-ir"];
const tests={python: "633c40af72834da8072f6dc41770f63dfc53f305ffcfbe0940a76f5dafe9a4b0",ruby: "4666200f37092ababf868c6cbb278070734b1146da9aa02339b2f0becea11d5c",rust: "63e9da6b047d87e2bf2e592c64a0dc6ced71bf0e9ca360a0bec13c4e8861bef7",dotnet: "f711c7e930148059b5f36a263b5edf65a0e7137c80b4cb489b4965df265c9f58"};
const names={python: "collections_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl",ruby: "collections-api-1.0.0-x86_64-linux.gem",dotnet: "Lean.Collections.1.0.0.nupkg",rust: "collections-api-1.0.0.crate"};
const hash=s=>assert.match(s,/^[0-9a-f]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;
/**
 * Check both builds, both author routes and each installed language floor.
 * Field IDs come only from fields compared by the public program bound to this archive.
 *
 * @param r - Replayed original package and consumer report.
 * @param host - Selected host, independent of the uploaded record.
 */
export function installedFieldPositions(r,host)
{
	assert.ok(Object.hasOwn(collectionHosts,host));assert.deepEqual([r.test,r.caller],[tests[host],collectionHosts[host][3]]);
	hash(r.comparison);hash(r.log);assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);
	for(const pass of Object.values(r.originals))
	{hash(pass.report);hash(pass.tap);}
	assert.deepEqual(r.routes.map(v=>v.path),paths);assert.notEqual(r.routes[0].receipt,r.routes[1].receipt);
	assert.notEqual(r.routes[0].archive.sha256,r.routes[1].archive.sha256);
	const ids=[];
	for(const v of r.routes)
	{
		assert.equal(v.host,host);assert.deepEqual(v.fields,fields);assert.equal(v.archive.path,"archives/"+names[host]);hash(v.archive.sha256);assert.ok(positive(v.archive.bytes));
		for(const k of ["receipt","binding","runtime","model","sourceTree","inner","facade","fileSet"]) hash(v[k]);
		assert.equal(v.calls.length,host==="python" ? 3 : 1);
		for(const [i,c] of v.calls.entries())
		{
			assert.equal(c.source,r.caller);assert.equal(c.installedReceipt,v.inner);assert.ok(c.checks>100000 && c.calls>3000 && c.rejected>=12);
			if(host==="python") assert.equal(c.version,i===2 ? "3.12.16" : "3.11.18");
			else assert.match(c.version,host==="dotnet" ? /^8\.0\.\d+$/u : host==="ruby" ? /^ruby 3\.3\.12 /u : /^rustc 1\.90\.0 /u);
		}
		for(const shape of fields)ids.push([host,shape,v.path,"field"].join("/"));
	}
	return ids;
}
/**
 * Refuse substituted uploads, unknown overlaps, a missing floor and partial source routes.
 *
 * @param exact - Already-qualified matrix coordinates.
 * @param ledger - Verified upload and compact receipt pins.
 * @param read - Byte reader for committed receipts.
 */
export function addInstalledFieldCells(exact,ledger,read)
{
	const pending=new Map(),seen=new Set();
	for(const [suite,pin] of Object.entries(ledger.installedFieldCorpus??{}))
	{
		const host=suite.split("-")[0];assert.ok(Object.hasOwn(collectionHosts,host));assert.equal(suite,host+"-collections");
		const lane=installedFieldLane(host),raw=read(suite),r=JSON.parse(raw),h=r.hosted;assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(positive(pin.voComment));
		assert.deepEqual([r.schemaVersion,r.scope,r.candidate,ledger.candidate,r.verifier,r.host,r.test,r.caller],[1,"installed-downstream-record-fields",corpusCandidate,corpusCandidate,lane.verifier,host,tests[host],collectionHosts[host][3]]);
		assert.deepEqual([h.run,h.job,h.attempt,h.conclusion,h.upload,h.digest],[lane.run,lane.jobs[host],1,"success",pin.upload,pin.digest]);
		assert.ok(positive(h.upload) && !seen.has(h.upload) && positive(h.bytes) && h.bytes<=256*1024**2);seen.add(h.upload);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
		for(const id of installedFieldPositions(r,host))
		{
			const shape=id.split("/")[1],prior=exact.get(id);
			if(prior)
			{
				if(host==="ruby" || host==="python") assert.ok(prior.evidence==="native-oracle-corpus" && ["bool","int","nat","string","array"].includes(shape),id);
				else if(shape==="array") assert.equal(prior.evidence,host==="rust" ? "cargo-compounds" : "nuget-compounds",id);
				else assert.ok(prior.evidence==="structured-payload-fields" && ["nat","string"].includes(shape),id);
				continue;
			}
			assert.ok(!pending.has(id));pending.set(id,{evidence: suite,voComment: pin.voComment});
		}
	}
	for(const [k,v] of pending) exact.set(k,v);return pending.size;
}

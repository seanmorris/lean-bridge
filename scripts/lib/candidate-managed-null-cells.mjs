/** @file Join the four independently inspected package identities to their three real downstream languages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {managedPositions,managedProfiles,managedRoutes,managedRuns,managedVerifier} from "./candidate-managed-null-origin.mjs";
import {checkManagedNullObservation} from "./candidate-managed-null-route.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const managedInspections={
	jvm: "9abd4793532289d95048c6660820cb63e13261e3f1e514395e5f0000db719792"
	, dotnet: "b79a9eb668035049272dc580d454ca6cfb569942156f7ccf205c98aec949cf72"
};
const replay=fiveProducers["managed-null-replay"],name="managed-host-null";
const digest=o=>sha256(canonicalJson(o)),hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
/**
 * Bind standalone installs to the full independent inspection, not just to a job or an aggregate count.
 *
 * @param r - Original JSON from the hosted consumer archive.
 * @param group - Selected ecosystem.
 */
export function checkManagedExecution(r,group)
{
	const profiles=managedProfiles[group],{run,job}=managedRuns[group];
	assert.deepEqual([r.schemaVersion,r.group,r.scope,r.candidate,r.verifier],[1,group,"managed-host-null-execute",corpusCandidate,managedVerifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion],[run,job,1,"success"]);
	assert.deepEqual(r.rows.map(x=>x.route),managedRoutes);
	for(const row of r.rows)
	{
		assert.deepEqual(row.embedded.positions,managedPositions);assert.deepEqual(Object.keys(row.local).sort(),[...profiles].sort());
		assert.deepEqual(row.builds.map(x=>x.pass),["first","second"]);assert.equal(row.observations.length,2);
		for(const obs of row.observations)
		{
			assert.deepEqual(obs.map(o=>o.profile),profiles);
			for(const o of obs)
			{
				const ext={java: "java",kotlin: "kt",dotnet: "cs"}[o.profile];
				checkManagedNullObservation(o,group,o.profile,row.inputs["tests/fixtures/host-null-consumers/"+o.profile+"."+ext],row.embedded);
				assert.equal(row.local[o.profile].interpreterSha256,o.interpreterSha256);
				if(group==="jvm") assert.equal(row.local[o.profile].classpathFilesSha256,o.classpathFilesSha256);
			}
		}
		for(const p of profiles)
		{
			const local=row.local[p],line="host-null-"+p+":22\n";
			assert.deepEqual([local.archive,local.first,local.relocated,local.receiptSha256,local.packageFileSetSha256],[row.archive,line,line,row.embedded.packageReceipt,row.embedded.fileSet]);
			const closure=["interpreterSha256",...(group==="jvm"?["classpathFilesSha256"]:["cacheFilesSha256","buildInputsSha256","deployedFilesSha256"])];
			for(const k of closure) hash(local[k]);
			assert.deepEqual(Object.keys(local).sort(),[...closure,"first","relocated","receiptSha256","packageFileSetSha256","archive"].sort());
		}
	}
	const inspection={...r,scope: "managed-host-null-inspect",rows: r.rows.map(row=>({...row,local: null}))};
	assert.equal(digest(inspection),managedInspections[group],"Does not reproduce the independently authenticated "+group+" inspection");
	return inspection;
}
/**
 * Validate all evidence before adding any keys to the position matrix.
 *
 * @param exact - Candidate matrix entries; unchanged on failure.
 * @param ledger - Release ledger with the replay digest and original artifact identity.
 * @param read - Compact receipt reader.
 */
export function addManagedNullCells(exact,ledger,read)
{
	const pin=ledger.managedHostNull;if(!pin) return 0;
	const b=read(name),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),pin.sha256);
	assert.deepEqual([r.schemaVersion,r.candidate,r.scope,r.verifier,ledger.candidate],[1,corpusCandidate,"replayed-"+name,replay.verifier,corpusCandidate]);
	assert.deepEqual(r.hosted,{run: replay.run,job: replay.job,attempt: 1,conclusion: "success",upload: pin.upload,bytes: pin.bytes,digest: pin.digest});
	assert.ok(Number.isSafeInteger(pin.upload) && pin.upload>0 && Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.ok(Number.isSafeInteger(pin.bytes) && pin.bytes>0 && pin.bytes<=1024**2);assert.match(pin.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.equal(r.log,pin.log);hash(r.log);assert.deepEqual(Object.keys(r.groups).sort(),["dotnet","jvm"]);
	const keys=[];for(const [g,profiles] of Object.entries(managedProfiles))
	{
		const record=r.groups[g];assert.equal(digest(record),pin.reports[g]);checkManagedExecution(record,g);
		for(const row of record.rows) for(const p of profiles) for(const pos of managedPositions)
			keys.push([p,"host-null",row.route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
	}
	for(const i of [0,1])
	{
		const a=r.groups.jvm.rows[i],d=r.groups.dotnet.rows[i];
		assert.equal(a.runtimeIdentity,d.runtimeIdentity);assert.equal(a.embedded.review,d.embedded.review);
	}
	assert.equal(new Set(keys).size,30);for(const k of keys) assert.ok(!exact.has(k),k);
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}

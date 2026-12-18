/** @file Bind object-identity credit to the original hosted callback packages and the twelve independent executions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {exchangeLane as lane,exchangeUpload as upload} from "./candidate-wit-exchange-origin.mjs";
import {checkExchangeReports} from "./candidate-wit-exchange-reports.mjs";

const hex=/^[0-9a-f]{64}$/u,routes=["ordinary","reviewed"];
const evidence="wit-exchange",local="55d36f22406ce9f1bbeb55467317978533942d4fd012bea6cb4dea025e1cbd38";
const pin={sha256: "f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04",voComment: 6404};
// SHA-256 of the exact five back-end source blobs at the frozen candidate commit.
const hashes={
	"dotnet/host-domain.c": "56064513bdb736376c8780c7f26bf31d2f91363803fea3f051a6c13a08ee7578"
	, "dotnet/host-domain.h": "3ece015e5ca249cb44c722b2ed201596ba3e0415d7c094ff9dd7095e8fcee8f0"
	, "dotnet/host-frame.h": "7033ed9a1bbc1b30bbc741422aa4c72a01a96928067cff355e043af1ec39216a"
	, "c/host-registry.h": "d1af8904a8ee500d2c1e1ad83de0bc209e1ab23f601786413bbea74b5c31e315"
	, "c/host-registry.c": "142ffa7b77c3b41b2c7b1e4d42f5cf3e12f9269f62dbd545887b135d97d060c1"
};
/**
 * Test cross-source identity, distinct packaging, callback behaviors and the verified ELF ownership domain.
 *
 * @param r - Independent replay of the original terminal upload.
 * @param baseline - Pinned source and consumer controls, not installed credit on their own.
 */
export function witExchangeKeys(r,baseline)
{
	const {log,...origin}=r.origin;assert.match(log,hex);
	assert.deepEqual(origin,{run: lane.run,job: lane.job,attempt: 1,upload: upload.id,digest: upload.digest,bytes: upload.size_in_bytes});
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.profile],
		[1,"hosted-wit-guest-object-exchange",corpusCandidate,lane.verifier,"native-wit-object-task-v1"]);
	assert.deepEqual([r.tools.run,r.tools.attempt,r.tools.candidate,r.tools.verifier,r.tools.sdk],
		[String(lane.run),"1",corpusCandidate,lane.verifier,baseline.toolchain.sdk]);
	assert.deepEqual(r.independent,{installedExecutions: 12,reprojectedArchives: 2,report: sha256(canonicalJson(r.client))});
	checkExchangeReports(r.author,r.author,r.client,r.client,baseline);
	assert.deepEqual(Object.keys(r.routes).sort(),routes);
	for(const route of routes)
	{
		const p=r.routes[route],a=r.author.rows[route],c=r.client.packages[route];
		for(const name of ["tree","receipt","archive","api","runtime","inner","domainLibrary"])assert.match(p[name],hex);
		const domain=sha256(canonicalJson({runtimeIdentity: p.runtime,owner: "wit-wasi",hashes}));
		assert.equal(p.hostDomain,"liblb_wit_wasi_host_domain_"+domain+".so");
		assert.deepEqual([p.tree,p.receipt,p.archive,p.members,p.runtime,p.domainLibrary],
			[a.tree,c.receipt,c.archive,1+c.verifiedMembers,r.routes.ordinary.runtime,r.routes.ordinary.domainLibrary]);
		assert.equal(p.api,"e668a6c8d63af6781f1264567d5fed20427b6328ea8b7db7541873914b871094");
	}
	for(const key of ["tree","receipt","archive","inner"])assert.notEqual(r.routes.ordinary[key],r.routes.reviewed[key]);
	return ["ordinary-source","reviewed-ir"].flatMap(route=>r.client.positions.map(pos=>"wit-wasi/host-object/"+route+"/"+pos));
}

/**
 * Credit all eight exact positions only after checking both records and every potential collision.
 *
 * @param exact - Previously accepted matrix positions.
 * @param ledger - Release ledger for the frozen candidate.
 * @param read - Read the verifier-pinned source or replay receipt by basename.
 */
export function addWitExchangeCells(exact,ledger,read)
{
	if(!ledger.witObjectExchange)return 0;
	assert.equal(ledger.candidate,corpusCandidate);assert.deepEqual(ledger.witObjectExchange,pin);
	const verified=(id,digest)=>{
		const bytes=read(id);assert.equal(sha256(bytes),digest,id);return JSON.parse(bytes);
	};
	const r=verified(evidence,pin.sha256),baseline=verified(evidence+"-local",local);
	assert.equal(sha256(canonicalJson(r)),pin.sha256);
	const keys=witExchangeKeys(r,baseline);
	for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence,voComment: pin.voComment});
	return keys.length;
}

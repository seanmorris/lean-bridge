/** @file Qualify only the four public positions witnessed by the full and result-only npm packages. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { nestedCheckedRecordBrowserEngines as engines,nestedCheckedRecordBrowserProfiles as browsers } from "../../tests/helpers/nested-checked-record-browser-fixture.mjs";
import { nestedCheckedRecordNpmExpected,nestedCheckedRecordNpmPositions,nestedCheckedRecordNpmRoutes } from "../../tests/helpers/nested-checked-record-npm-fixture.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const tsSources={
	full: "e14143d4201efa1e8731c8fb2326685810239dc70b9e0407112ef847504d6459"
	, "result-only": "62292fa69a29b04a6790a7fef6564b3075c70a3c04a5f6b0a8ac79a345042528"
};
const digest=s=>assert.match(s,/^[0-9a-f]{64}$/u);

/**
 * Reconcile each original checker output with the emitted TypeScript execution
 * of the very same installed package. A result-only source proves no input.
 *
 * @param row - One replayed route and API mode.
 * @param [candidate] - Exact product revision; historical ledgers keep their original default.
 */
export function checkNestedBrowserSelection(row,candidate=corpusCandidate)
{
	const {accepted: a,typescript: t,build,route}=row; assert.ok(nestedCheckedRecordNpmRoutes.includes(route));
	const full=route.endsWith("-full"),mode=full ? "full" : "result-only";
	assert.equal(sha256(canonicalJson(a)),row.original);
	assert.deepEqual([a.route,a.mode,a.producerCommit,a.consumerCommit],[route,mode,candidate,candidate]);
	assert.deepEqual([a.engines,a.profiles,a.browserExecutions,a.lifecycleObservations],[engines,browsers,12,51]);
	assert.deepEqual(Object.keys(a.browserVersions).sort(),engines);
	for(const version of Object.values(a.browserVersions)) assert.match(version,/^\d+(?:\.\d+)+$/u);
	assert.deepEqual(a.controls,{record: 170,npmReport: 10,npmAdapter: full ? 7 : 4,browser: 162});
	for(const [k,n] of Object.entries(nestedCheckedRecordNpmExpected(route))) assert.equal(a[k],n);
	assert.deepEqual(row.positions,nestedCheckedRecordNpmPositions[mode]);
	assert.equal(row.callers["check.mjs"],"abf9e5b9f2e2fe6622cdd39e1f594e3d14ca9a345b0bed435a50bfe8f308c751");
	for(const key of ["receiptSha256","componentArchiveSha256","runtimeArchiveSha256","bindingIrSha256","authorInputsSha256"]) digest(build[key]);
	assert.deepEqual([t.receiptSha256,t.component,t.runtime],[build.receiptSha256,build.componentArchiveSha256,build.runtimeArchiveSha256]);
	assert.equal(t.sourceSha256,tsSources[mode]); for(const hash of [t.declarationsSha256,t.emittedSha256,t.compilerSha256]) digest(hash);
	assert.match(t.tsc,/^Version \d+\.\d+\.\d+/u);
	const result={fields: ["digit","word"],digits: ["0","0"],words: ["5","6"]};
	assert.deepEqual(t.result,full ? {...result,rejected: ["proof","digit","word","relation"],recovered: "3",nested: "13"} : {...result,noInput: true});
}

/**
 * Accept only the original replay pinned by the ledger. Browser engines and
 * result-only confirmations of a previously seen output are not extra cells.
 *
 * @param exact - Other admitted evidence; this batch has no overlap.
 * @param ledger - Candidate and immutable compact receipt pin.
 * @param read - Evidence reader.
 */
export function addNestedBrowserCells(exact,ledger,read)
{
	const pin=ledger.nestedBrowser; if(!pin) return 0;
	const key="nested-record-npm",raw=read(key),r=JSON.parse(raw),h=r.hosted;
	assert.equal(sha256(raw),pin.sha256); assert.equal(ledger.candidate,corpusCandidate);
	assert.deepEqual([r.schemaVersion,r.candidate,r.scope,r.verifier],[1,corpusCandidate,"installed-nested-record-npm",pin.verifier]);
	assert.deepEqual([h.runId,h.runAttempt,h.job.id,h.artifact.id,h.artifact.apiDigest],[pin.run,1,pin.job,pin.upload,pin.digest]);
	assert.equal(h.artifact.apiDigest,"sha256:"+h.artifact.sha256); digest(h.artifact.sha256);
	assert.equal(h.artifact.name,"candidate-npm-nested-records-"+corpusCandidate+"-"+r.verifier);
	assert.deepEqual([h.repository,h.workflow,h.event],["seanmorris/lean-bridge",".github/workflows/candidate-npm-corpus.yml","create"]);
	assert.equal(h.job.name,"Four nested checked-record selections from the sparse candidate");
	assert.equal(r.checker,"6b7552bf88794aba3aba250703527653eff232483c5948effd16cb3c0e358df3");
	assert.deepEqual(r.routes.map(row=>row.route),nestedCheckedRecordNpmRoutes); assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	const ids=[]; for(const row of r.routes)
	{
		checkNestedBrowserSelection(row); if(!row.route.endsWith("-full")) continue;
		const path=row.route.startsWith("ordinary-") ? "ordinary-source" : "reviewed-ir";
		for(const host of ["node-javascript","node-typescript",...browsers])
			for(const [shape,p] of [["proof","field"],["checked-record","parameter"],["checked-record","result"],["checked-record","field"]])
				ids.push([host,shape,path,p].join("/"));
	}
	assert.equal(new Set(ids).size,40); for(const id of ids) assert.ok(!exact.has(id),id);
	for(const id of ids) exact.set(id,{evidence: key,voComment: pin.voComment}); return ids.length;
}

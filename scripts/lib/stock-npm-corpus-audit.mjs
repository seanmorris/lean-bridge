/** @file Check both products' named installs against the independently verified producer receipts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusPackages} from "./candidate-npm-corpus.mjs";
import {npmCorpusClaims,repairedNpmLane,successorNpmLane} from "./successor-npm-corpus.mjs";
import {checkNamedCorpusRow,repairedNamedReceiptPositions} from "./repaired-npm-client-observations.mjs";

/**
 * Load the exact producer record and rederive its position claims before checking any new client.
 *
 * @param mode - Historical or repaired release selection.
 */
export async function stockCorpusParent(mode)
{
	assert.ok(["historical","repaired"].includes(mode));
	const old=mode==="historical",lane=old?successorNpmLane:repairedNpmLane;
	const file=old?"successor-c601940/npm-corpus-hosted.json":"package-repair-f3376a0/npm-original-corpus.json";
	const raw=await readFile(new URL("../../docs/evidence/"+file,import.meta.url)),parent=JSON.parse(raw);
	const digest=sha256(raw);
	assert.equal(digest,old?"8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc":"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438");
	assert.deepEqual(parent.hosted,parent.documents["npm-direct-corpus"].hosted);
	assert.deepEqual(npmCorpusClaims(parent,lane),parent.positions);
	return {parent,lane,digest};
}

/**
 * Require all six releases, both placements, both public Node consumers and three browser hosts.
 *
 * @param origin - Independently pinned producer.
 * @param named - Downstream report.
 * @param facts - Original member inventories read from the authenticated handoffs.
 */
export function checkStockCorpusClients(origin,named,facts)
{
	const {parent,lane}=origin;
	const h=parent.hosted,old=lane===successorNpmLane;
	const scope=old?"historical-stock-npm-corpus-controls":"named-repaired-npm-corpus-clients";
	assert.deepEqual(named,{
		schemaVersion: 1,scope
		, product: lane.artifactProduct,producer: lane.verifier
		, hosted: {run: lane.run,job: lane.job,upload: h.artifact.id,digest: h.artifact.apiDigest,bytes: h.artifact.bytes,log: h.log}
		, rows: named.rows
	});
	const keys=Object.keys(corpusPackages).flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>s+"/"+r)).sort();
	assert.deepEqual(Object.keys(facts).sort(),keys);
	assert.deepEqual(named.rows.map(r=>r.suite+"/"+r.route).sort(),keys);
	for(const row of named.rows)checkNamedCorpusRow(parent,row,facts[row.suite+"/"+row.route]);
	assert.equal(new Set(named.rows.map(r=>sha256(canonicalJson(r.calls)))).size,keys.length);
}

const pins={
	historical: "61485ebcd78f463c08ff867311f02598dbedaa8695016894dc02cfe6e0565a95"
	, repaired: "fe2ca4e1860dda6b13fe9c8ebdf5dcdeaa1994de4bfdcfe3bb7805a93e1326ef"
};

/**
 * Restore the twelve verified installations from the identical original client rows.
 * Keep product-specific producer and downstream upload identities separate.
 *
 * @param receipts - Complete verified reports, or their compact form without duplicate rows.
 */
export async function stockCorpusAudit(receipts)
{
	const base=new URL("../../docs/evidence/package-repair-f3376a0/",import.meta.url);
	const bytes=await readFile(new URL("npm-named-corpus.json",base));
	assert.equal(sha256(bytes),"319b77ca120be3c7c3478aa476d94dc3277eb3a1a51fc366965aa6e64b845e17");
	const original=JSON.parse(bytes),compact={};
	const positions=repairedNamedReceiptPositions(await readFile(new URL("npm-original-corpus.json",base)),original);
	assert.deepEqual(Object.keys(receipts).sort(),Object.keys(pins));
	for(const mode of Object.keys(pins))
	{
		const origin=await stockCorpusParent(mode),record=receipts[mode];
		assert.deepEqual(origin.parent.positions,positions);
		assert.deepEqual([record.mode,record.parent],[mode,origin.digest]);
		const {rows=original.named.rows,...header}=record.named;
		const named={...header,rows};
		checkStockCorpusClients(origin,named,original.facts);
		assert.deepEqual(rows,original.named.rows);
		assert.equal(sha256(canonicalJson({...record,named})),pins[mode]);
		compact[mode]={...record,named: header};
	}
	return compact;
}

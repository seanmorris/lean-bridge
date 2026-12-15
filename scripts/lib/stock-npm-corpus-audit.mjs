/** @file Check both products' named installs against the independently verified producer receipts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusPackages} from "./candidate-npm-corpus.mjs";
import {npmCorpusClaims,repairedNpmLane,successorNpmLane} from "./successor-npm-corpus.mjs";
import {checkNamedCorpusRow} from "./repaired-npm-client-observations.mjs";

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

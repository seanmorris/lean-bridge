/** @file Reconstruct the twelve guarded npm corpus observations from independently verified releases. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stockCorpusParent,checkStockCorpusClients,stockCorpusAudit} from "../scripts/lib/stock-npm-corpus-audit.mjs";
const root=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url);
const raw=readFileSync(new URL("npm-corpus-process-audit.json",root));
const records=JSON.parse(raw),original=JSON.parse(readFileSync(new URL("npm-named-corpus.json",root)));

test("the complete six-install report for each producer reconstructs from its own upload and identical client observations",async()=>{
	assert.equal(sha256(raw),"14306595d2f86e2510254c42f4b92f4ee5f31eb0c2b3eecaeb5317c5dafbfcd5");
	assert.equal(canonicalJson(await stockCorpusAudit(records)),raw.toString());
	const swapped=structuredClone(records);
	swapped.repaired.hosted=swapped.historical.hosted;
	await assert.rejects(stockCorpusAudit(swapped));
});

test("a missing route, foreign archive, changed result or missing relocated browser cannot pass",async()=>{
	const origin=await stockCorpusParent("historical");
	const named={...records.historical.named,rows: original.named.rows};
	checkStockCorpusClients(origin,named,original.facts);
	for(const change of [
		r=>{r.rows.pop();}
		, r=>{r.rows[0]=r.rows[1];}
		, r=>{r.hosted=records.repaired.named.hosted;}
		, r=>{r.rows[2].facts.runtime="0".repeat(64);}
		, r=>{r.rows[3].calls.profiles["node-javascript"].observation={};}
		, r=>{r.rows[1].calls.profiles["node-typescript"].relocated=false;}
		, r=>{delete r.rows[4].calls.browsers.plain.relocated.webkit;}
		, r=>{delete r.rows[5].calls.browsers.react.first.firefox;}
	]) {
		const changed=structuredClone(named);change(changed);
		assert.throws(()=>checkStockCorpusClients(origin,changed,original.facts));
	}
});

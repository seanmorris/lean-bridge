/** @file Admit exact PHP-Wasm callable cases once per author route, not per browser or loader. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {referenceDigest} from "./candidate-portable-fields.mjs";
import {checkZendPrices} from "./candidate-zend-fields.mjs";

/**
 * Match both author receipts to the Java price outputs before admitting any position.
 *
 * @param exact - Matrix cells accumulated before this receipt.
 * @param ledger - Pinned candidate evidence inventory.
 * @param read - Reader for independently replayed receipt bytes.
 */
export function addZendPriceCells(exact,ledger,read)
{
	const pin=ledger.zendPrices;if(!pin)return 0;
	const raw=read("zend-prices"),r=JSON.parse(raw),ref=read("managed-fields"),reference=JSON.parse(ref);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.equal(pin.sha256,"2f789da96ce9499cb8ebe9a9fc83ccd088d2d39824b7706a60836ffb04eb8c11");
	assert.deepEqual([ledger.managedFields.sha256,sha256(ref)],[referenceDigest,referenceDigest]);assert.deepEqual(pin.uploads,r.pins);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier,r.run,r.job,r.attempt,r.conclusion],[corpusCandidate,corpusCandidate,1,"installed-zend-prices","44ec8c53c8d3a8f1247907f8ca0792a84a8aa209",48170642416,147847353664,1,"success"]);
	const {original,fields}=r.groups;
	for(const [stage,g] of Object.entries(r.groups))assert.equal(sha256(canonicalJson(g)),r.pins[stage].comparison);
	assert.deepEqual(original.records.first.rows,original.records.second.rows);
	const rows=original.records.first.rows;assert.notEqual(rows.ordinary.receipt,rows.reviewed.receipt);
	assert.notEqual(rows.ordinary.tree,rows.reviewed.tree);assert.deepEqual(original.tools,fields.tools);
	const add=[];
	for(const [route,path] of [["ordinary","ordinary-source"],["reviewed","reviewed-ir"]])
	{
		const source=rows[route],field=fields.records[route];
		for(const k of ["archives","installed","observer","receipt"])assert.deepEqual(field[k],source[k]);
		checkZendPrices(source.observations,false);checkZendPrices(field.observations,true);
		for(const {result} of field.observations)
			assert.deepEqual(reference.groups.jvm.rows[route].facts.java.runs,Array(2).fill(result.rows.map(x=>x.join(",")+"\n").join("")));
		for(const [shape,positions] of [["callback",["result","callback-parameter","callback-result","field"]],["closure",["field","parameter","callback-parameter","callback-result"]]])
			for(const pos of positions)
			{
				const key=["php-wasm",shape,path,pos].join("/");assert.ok(!exact.has(key),key);add.push(key);
			}
	}
	for(const k of add)exact.set(k,{evidence: "zend-prices",voComment: pin.voComment});return add.length;
}

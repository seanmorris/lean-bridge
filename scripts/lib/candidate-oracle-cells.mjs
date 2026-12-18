/** @file Join original installed oracle observations to individual candidate positions. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCases,corpusHostCase,corpusLibraries } from "../../tests/fixtures/type-corpus/cases.mjs";

const hosts=["c","cpp","python","ruby"], routes=["ordinary-source","reviewed-ir"];
const fields=["array","bool","int","nat","string"];
const direct=["array","bool","bytes","float32","float64","int","int16","int32","int64","int8","nat","record","string","uint16","uint32","uint64","uint8","unit"];

/**
 * Require a positive oracle result from both source libraries for every position.
 * Compile-only negatives, additional toolchains and extra executions never add cells.
 *
 * @param exact - Cells already qualified by another caller.
 * @param ledger - Candidate and immutable receipt pin.
 * @param read - Compact evidence reader.
 */
export function addOracleCells(exact,ledger,read)
{
	const {sha256: digest,voComment}=ledger.nativeOracle;
	const bytes=read("native-oracle-corpus"); assert.equal(sha256(bytes),digest);
	const receipt=JSON.parse(bytes);
	assert.deepEqual([receipt.candidate,receipt.inventoryBlob,receipt.scope],[ledger.candidate,ledger.inventoryBlob,"installed-native-oracle-observations"]);
	assert.equal(receipt.hosted.runId,48007325332);
	assert.equal(receipt.hosted.artifact.sha256,"de99aeb676c67804f285f309feb373821659152b111e91bd0dccf11ea209b1eb");
	assert.deepEqual(receipt.accepted.map(r=>[r.library,r.route]),corpusLibraries.flatMap(l=>routes.map(r=>[l.id,r])));
	for(const l of corpusLibraries)
	{
		const [a,b]=receipt.accepted.filter(r=>r.library===l.id); assert.equal(a.oracle,b.oracle);
		for(const r of [a,b])
		{
			assert.deepEqual(r.archives.map(p=>p.target),["c","cpp","pypi","rubygems"]);
			assert.equal(new Set(r.archives.map(p=>p.runtime)).size,1);
			assert.deepEqual(r.python,["3.11.18","3.12.16"]); assert.equal(r.ruby,"3.3.12");
		}
	}
	const catalog=new Map(corpusLibraries.flatMap(corpusCases).map(c=>[c.id,c]));
	const rows=new Map(receipt.observations); assert.equal(rows.size,receipt.observations.length);
	let added=0;
	for(const host of hosts) for(const route of routes) for(const shape of direct)
		for(const position of ["parameter","result",...fields.includes(shape) ? ["field"] : []])
		{
			const id=[host,shape,route,position].join("/"), ids=rows.get(id);
			assert.ok(ids?.length,id); assert.equal(new Set(ids).size,ids.length);
			const positives=new Set();
			for(const witness of ids)
			{
				const entry=catalog.get(witness); assert.ok(entry,witness);
				assert.ok(entry.coverage.some(c=>c.shape===shape && c.positions.includes(position)),id);
				const {kind}=corpusHostCase(entry,host).expectation; assert.notEqual(kind,"compile-rejection");
				if(kind==="lean-oracle") positives.add(witness.split("/")[0]);
			}
			assert.deepEqual([...positives].sort(),["shop","telemetry"],id);
			assert.ok(!exact.has(id),id); exact.set(id,{evidence: "native-oracle-corpus",voComment}); added++;
		}
	assert.equal(added,rows.size,"Out-of-scope oracle position");
}

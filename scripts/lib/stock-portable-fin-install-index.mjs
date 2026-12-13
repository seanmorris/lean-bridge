/**
 * @file Authenticate the independent portable callback installs before counting their coverage.
 */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {pinnedStockFinUploads,qualifyStockFinPair} from "./stock-portable-fin-evidence.mjs";

export const stockPortableFinInstallIndexSha256="ab70258d5e9d3befcf26aeb533cd34d7e78d4ce9f62afc56ffa39e5feafe03a7";

/**
 * Recheck both repaired callback suites and return their unique installed positions.
 *
 * @param bytes - Read an evidence filename relative to the package-repair evidence folder.
 * @param existing - Coverage positions already contributed by other receipts.
 */
export async function installedStockPortableFinPositions(bytes,existing)
{
	const raw=await bytes("portable-bounded-callback-installs.json");
	assert.equal(sha256(raw),stockPortableFinInstallIndexSha256);
	const index=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(index));
	assert.deepEqual([index.scope,Object.keys(index.suites).sort()],
		["stock-installed-portable-bounded-callbacks",["language-fin","option-fin"]]);
	const authentic=await pinnedStockFinUploads(),positions=[],roots=new Set();
	for(const suite of ["language-fin","option-fin"])
	{
		const record=index.suites[suite];assert.deepEqual(record.auth,authentic[suite]);
		const ids=await qualifyStockFinPair(suite,record.controls,record.repairs,record.auth,new Set([...existing,...positions]),roots);
		assert.deepEqual(record.positions,ids);positions.push(...ids);
	}
	assert.equal(roots.size,16);assert.equal(positions.length,12);assert.deepEqual(index.positions,positions);
	return positions;
}

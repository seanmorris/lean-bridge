/** @file Authenticate the copied PHP-Wasm callable clients against installed results for each release. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedPhpWasmInventory} from "./repaired-php-wasm-deliveries.mjs";

const suites=["callables","structured-callables"];
const read=folder=>readFile(new URL("../../docs/evidence/"+folder+"/php-wasm-corpus-hosted.json",import.meta.url));

/**
 * Bind every guarded browser and Node result to its original execution and separately installed Node digest.
 * The full hosted matrix includes Composer. The embedded replay does not.
 *
 * @param raw - Original release receipt.
 * @param mode - Historical control or repaired installation.
 * @param report - Output of the guarded replay.
 */
function checkRelease(raw,mode,report)
{
	const parent=JSON.parse(raw);
	assert.deepEqual(Object.keys(report.reports).sort(),suites);
	for(const slug of suites)
	{
		const {hosted,install}=parent.suites[slug],rows=report.reports[slug];
		assert.deepEqual(rows.map(row=>row.route),hosted.rows.map(row=>row.path));
		for(const [i,{route,observations}] of rows.entries())
		{
			assert.equal(report.browserHash,hosted.routes[route].tools.browser);
			const calls=hosted.rows[i].calls.filter(([,arrangement])=>arrangement!=="composer");
			assert.deepEqual(observations.map(x=>[x.realm,x.arrangement,x.loading,x.mode,x.checks]),calls);
			for(const {realm,arrangement,...result} of observations)
			{
				const run=install.routes[route].runs.find(x=>x.loading===result.loading&&x.mode===result.mode);
				assert.equal(sha256(canonicalJson(result)),run.observed,[mode,slug,route,realm,arrangement].join("/"));
			}
			assert.deepEqual(rows[i],{route,observations});
		}
	}
	assert.deepEqual(report,{mode,parent: sha256(raw),browserHash: report.browserHash,reports: report.reports});
}

/**
 * Check both independently collected transcripts while indexing only repaired case IDs.
 *
 * @param pair - Historical and repaired transcripts.
 */
export async function phpWasmCallableAudit(pair)
{
	const historical=await read("successor-c601940"),repaired=await read("package-repair-f3376a0");
	assert.equal(sha256(repaired),"6b8c44336572a0ef0a36b0e5c35cbc957843410212cef770c7835e3059a65c3f");
	const bundle=JSON.parse(repaired);
	repairedPhpWasmInventory(historical,bundle);
	assert.deepEqual(Object.keys(pair).sort(),["historical","repaired"]);
	for(const [mode,raw] of Object.entries({historical,repaired}))checkRelease(raw,mode,pair[mode]);
	const positions=suites.flatMap(slug=>bundle.suites[slug].positions).sort();
	assert.equal(new Set(positions).size,positions.length);
	return positions;
}

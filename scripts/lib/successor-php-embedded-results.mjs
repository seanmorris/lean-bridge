/** @file Read observed Node outputs from the two independently built PHP-Wasm archives. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

/**
 * The callable driver prints loading/mode itself; the corpus harness records them alongside stdout.
 * Reconstruct the exact stdout object, not just its successful check count.
 *
 * @param suite - Exact PHP-Wasm suite selecting the driver.
 * @param first - First original build directory.
 * @param second - Independent second original build directory.
 */
export async function originalPhpEmbeddedResults(suite,first,second)
{
	const direct=["php-wasm-callables","php-wasm-structured-callables"].includes(suite),builds=[];
	for(const dir of [first,second])
	{
		const {reports}=JSON.parse(await readFile(join(dir,"report.json")));
		assert.deepEqual(reports.map(r=>r.path),["ordinary-source","reviewed-ir"]);
		const routes={};
		for(const row of reports)
		{
			const xs=(row.phpWasm??row).executions.filter(e=>e.realm==="node"&&e.arrangement==="embedded");
			assert.deepEqual(xs.map(e=>[e.loading,e.mode]),["startup","lazy"].flatMap(l=>["weak","strict"].map(m=>[l,m])));
			routes[row.path]=xs.map(({realm,arrangement,loading,mode,...result})=>{
				assert.equal(realm,"node");assert.equal(arrangement,"embedded");
				const stdout=direct?{loading,mode,...result}:result;
				return {loading,mode,observed: sha256(canonicalJson(stdout))};
			});
		}
		builds.push(routes);
	}
	assert.deepEqual(builds[0],builds[1]);return builds[0];
}

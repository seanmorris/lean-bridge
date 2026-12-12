/** @file Join real CPython 3.12 observations to the exact 3.11 package, case results and author routes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {scriptedReceiptPins} from "./successor-scripted-oracle-claims.mjs";

/**
 * Reject a different wheel, a missing error case or an import outside the moved environment.
 *
 * @param report - Complete supplementary interpreter run, authenticated by its caller.
 */
export async function pythonOracleClaims(report)
{
	assert.deepEqual([report.scope,report.product,report.version],["installed-successor-python312-oracle","c601940973e36c37c08b118f29538180f435b2ae","CPython 3.12.16"]);
	assert.deepEqual(Object.keys(report.results).sort(),Object.keys(scriptedReceiptPins).sort());const positions=[];
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const ids=[];
		for(const lib of ["shop","telemetry"])
		{
			const key=lib+"-"+route,row=report.results[key],raw=await readFile(new URL("../../docs/evidence/successor-c601940/scripted-oracle/"+key+"-hosted.json",import.meta.url));
			assert.equal(sha256(raw),scriptedReceiptPins[key]);const r=JSON.parse(raw),p=r.installs.python;
			assert.deepEqual([row.primary,row.archive,row.upload,row.oracle,row.caller],[sha256(raw),p.archive.sha256,r.hosted.upload,r.oracle,p.caller]);
			assert.deepEqual([row.observed.profile,row.observed.hostVersion,row.observed.module,row.observed.results.length],["python","3.12.16",p.module,p.cases]);
			assert.equal(sha256(canonicalJson({...row.observed,hostVersion: "3.11.18"})),p.observation);
			assert.match(row.request,/^[0-9a-f]{64}$/u);assert.equal(row.installed.module,"lib/python3.12/site-packages/"+p.module+"/__init__.py");
			assert.equal(row.installed.observation,sha256(canonicalJson(row.observed)));assert.equal(row.relocated,row.installed.observation);
			ids.push(new Set(Object.keys(p.positives)));
		}
		positions.push(...[...ids[0]].filter(id=>ids[1].has(id)));
	}
	return [...new Set(positions)].sort();
}

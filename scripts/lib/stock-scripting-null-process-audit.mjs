/** @file Retain installer-specific tree digests while checking the complete nullable application receipts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkHistoricalScriptingNull,repairedScriptingNullPositions} from "./repaired-scripting-null-inventory.mjs";
import {checkFreshScriptingNull} from "./repaired-scripting-null-installs.mjs";

const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));
const hash=v=>sha256(canonicalJson(v));
const readInstallIds=fresh=>({
	python: fresh.python.map(({closure: {baselineSha256,environmentSha256}})=>({baselineSha256,environmentSha256}))
	, perl: fresh.perl.map(({row})=>row.files)
});
/**
 * Update only the installation inventories, never packages, interpreters, ABI or application data.
 *
 * @param fresh - Expected named installations on one route.
 * @param ids - Two Python environment pairs and eight Perl prefix digests.
 */
function applyInstallIds(fresh,ids)
{
	assert.equal(ids.python.length,2);
	assert.equal(ids.perl.length,8);
	for(const [i,entry] of fresh.python.entries())
	{
		const {baselineSha256,environmentSha256}=ids.python[i];
		assert.notEqual(baselineSha256,environmentSha256);
		entry.closure.baselineSha256=baselineSha256;
		entry.closure.environmentSha256=environmentSha256;
	}
	for(const [i,{row}] of fresh.perl.entries())row.files=ids.perl[i];
	assert.deepEqual(readInstallIds(fresh),ids);
	for(const value of [...ids.python.flatMap(Object.values),...ids.perl])
		assert.match(value,/^[a-f0-9]{64}$/u);
}

/**
 * Reconstruct the two controls and the full repaired report, including both author routes.
 *
 * @param source - Fresh reports by filename or a compact receipt to verify offline.
 */
export async function scriptingNullProcessAudit(source)
{
	const full=typeof source==="function",reports={},controls={};
	const earlier=await read("../successor-c601940/scripting-host-null-hosted");
	const check=async(name,raw,rows)=>{
		const expected=JSON.parse(raw),observed=full?await source(name):null;
		const ids=full?rows(observed).map(r=>readInstallIds(r.fresh)):source.reports[name].ids;
		const installs=rows(expected);
		assert.equal(ids.length,installs.length);
		for(const [i,row] of installs.entries())applyInstallIds(row.fresh,ids[i]);
		if(full)assert.deepEqual(observed,expected,name);
		reports[name]={baseline: sha256(raw),ids,observed: hash(expected)};
		return expected;
	};
	for(const route of ["ordinary","reviewed"])
	{
		const name="scripting-null-"+route+"-control",raw=await read(name);
		controls[route]=raw;
		checkHistoricalScriptingNull(earlier,route,await check(name,raw,v=>[v]));
	}
	const raw=await read("scripting-host-null");
	assert.equal(sha256(raw),"a79c9d0302c1052ad11c97e8afe84f60ff3ed49bc36a0a6dff0d4e4eae2380fd");
	const repaired=await check("scripting-host-null",raw,v=>v.rows);
	for(const row of repaired.rows)checkFreshScriptingNull(row,row.fresh);
	const {positions}=repairedScriptingNullPositions(earlier,controls,repaired,new Set());
	const receipt={suite: "scripting-null",positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

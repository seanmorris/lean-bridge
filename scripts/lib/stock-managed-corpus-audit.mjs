/** @file Bind fresh managed corpus reports to both verified release families. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmFixtures} from "./candidate-jvm-corpus.mjs";
import {nugetFixtures} from "./candidate-nuget-corpus.mjs";
import {verifiedRepairedNugetCases} from "./repaired-system-receipts.mjs";
import {verifiedRepairedJvmCases} from "./successor-jvm-corpus.mjs";

const digest=value=>sha256(canonicalJson(value));
const folders={historical: "successor-c601940",repaired: "package-repair-f3376a0"};

/**
 * Reconstruct each expected public result from the signed-off archive comparisons.
 * A consumer report must match its own parent even when two products shipped identical binaries.
 *
 * @param family - JVM or NuGet archive group.
 * @param mode - Historical control or repaired release.
 * @param raw - Pinned archive comparison for this product.
 */
function expectedReport(family,mode,raw)
{
	const {results}=JSON.parse(raw),observations=[];
	for(const suite of Object.keys(family==="jvm"?jvmFixtures:nugetFixtures))
	{
		for(const row of results[suite])
		{
			const route=row.path;
			if(family==="jvm")
			{
				const archive=row.artifacts.find(item=>item.path.endsWith(".jar")).sha256;
				for(const result of row.callers)observations.push({suite,route,archive,result});
			}
			else observations.push({suite,route,archive: row.archive.sha256,facts: row.facts});
		}
	}
	return {mode,parent: sha256(raw),observations};
}

/**
 * Compare canonical fresh report bytes, or independently reconstruct a retained index.
 * Only the repaired positions are indexed. The controls never add installed credit.
 *
 * @param input - Function returning fresh report bytes by name, or the complete retained record.
 */
export async function managedCorpusAudit(input)
{
	const reports={},positions=[];
	for(const family of ["jvm","nuget"])
	{
		const read=mode=>readFile(new URL("../../docs/evidence/"+folders[mode]+"/"+family+"-corpus-hosted.json",import.meta.url));
		const historical=await read("historical"),repaired=await read("repaired");
		positions.push(...family==="jvm"?verifiedRepairedJvmCases(historical,repaired):verifiedRepairedNugetCases(repaired,historical));
		for(const [mode,raw] of Object.entries({historical,repaired}))
		{
			const key=family+"-"+mode,expected=expectedReport(family,mode,raw);
			const hash=digest(expected);
			if(typeof input==="function")
				assert.equal(sha256(await input(key)),hash,key+" original callers or archive identities changed");
			reports[key]={parent: expected.parent,sha256: hash,clients: expected.observations.length};
		}
	}
	positions.sort();
	assert.equal(new Set(positions).size,positions.length);
	const record={scope: "stock-managed-corpus-process-audit",reports,positions: digest(positions)};
	if(typeof input!=="function")assert.deepEqual(input,record);
	return {record,positions};
}

/** @file Bind installed field clients to the two independently authenticated Maven releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {jvmFieldSuites} from "./candidate-jvm-corpus.mjs";
import {repairedJvmFieldInventory} from "./repaired-jvm-field-inventory.mjs";

/** Check both product receipts and derive only the repaired positions. */
export async function jvmFieldParents()
{
	const historical=await readFile(new URL("../../docs/evidence/successor-c601940/jvm-fields-hosted.json",import.meta.url));
	const repaired=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/jvm-fields.json",import.meta.url));
	assert.equal(sha256(repaired),"3338ad333b81b07445c2c2c48e6175a80bd606baa4f09dab6e959e543b20da1f");
	const {positions}=repairedJvmFieldInventory(historical,JSON.parse(repaired));
	return {historical,repaired,positions};
}

/**
 * Require separate reports for both products, including identical JARs.
 * Historical reports carry counts; the inventory checks those counts against
 * the original fixture sources and the repaired rejection IDs.
 *
 * @param check - Compare fresh canonical reports or reconstruct their retained digests.
 */
export async function recheckJvmFields(check)
{
	const {historical,repaired,positions}=await jvmFieldParents();
	const repair=JSON.parse(repaired);
	for(const [mode,raw] of Object.entries({historical,repaired}))
	{
		const parent=sha256(raw),{suites}=JSON.parse(raw),observations=[];
		for(const suite of Object.keys(jvmFieldSuites))
		{
			const {routes}=suites[suite];
			for(const route of ["ordinary-source","reviewed-ir"])
			{
				const {archive,pom,callers}=Array.isArray(routes)?routes.find(row=>row.path===route):routes[route];
				for(const profile of ["java","kotlin"])
				{
					const {source,signatures,checks,calls}=callers[profile];
					const {rejections}=repair.suites[suite].routes[route].callers[profile];
					observations.push({suite,route,profile,archive,pom,source,signatures,checks,calls,rejections});
				}
			}
		}
		await check("jvm-fields-"+mode,{mode,parent,observations},()=>[]);
	}
	return positions;
}

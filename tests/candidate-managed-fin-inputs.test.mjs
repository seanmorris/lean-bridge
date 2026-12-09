/** @file Host identity, relocation and cross-language results for the managed direct-Fin driver. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkManagedFinResults,managedFinObserved,managedFinHosts} from "../scripts/lib/candidate-managed-direct-fin.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";
test("each managed client must agree on Fin values after relocation and pass its own complete suite",()=>{
	for(const [profile,p] of Object.entries(managedFinHosts))
	{
		const stdout=profile+"-fin-ok:"+p.checks+"\n",out=[[stdout,stdout],[portableFinOutput,portableFinOutput]];
		assert.equal(checkManagedFinResults(profile,out),p.checks);
		const client={archive: "a".repeat(64),checks: p.checks,observations: out.map(([original,relocated],i)=>({id: i?"boundary":"original",source: i?p.boundary:p.source,original,relocated}))};
		assert.deepEqual(managedFinObserved(profile,client),{archive: client.archive,checks: p.checks,outputs: out});
		for(const edit of [c=>{c.observations[1].relocated=c.observations[1].relocated.replace("slot:14","slot:13");},c=>{c.observations[0].source=p.boundary;},c=>{c.checks--;},c=>{c.observations.reverse();}])
		{const changed=structuredClone(client);edit(changed);assert.throws(()=>managedFinObserved(profile,changed));}
	}
});

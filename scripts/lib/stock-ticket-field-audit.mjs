/** @file Authenticate Ticket field applications and the distinct .NET exchange caller against both installed releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedManagedTicketPositions} from "./repaired-managed-ticket-inventory.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {recursiveNugetImage} from "./repaired-nuget-recursive-install.mjs";

const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));
const hash=v=>sha256(canonicalJson(v));

/** Authenticate producer, restored controls and the previously audited application subset. */
export async function ticketFieldInputs()
{
	const earlier=await read("../successor-c601940/managed-exchange-hosted");
	const control=await read("managed-ticket-install-controls"),raw=await read("managed-exchange");
	assert.equal(sha256(raw),"19bc549fc913eb0af6a35d43af7cdb56b980f2e344d6ef71e31204255751c29a");
	const repaired=JSON.parse(raw),all=repairedManagedTicketPositions(earlier,control,repaired);
	const prior=await read("managed-ticket-process-audit");
	assert.equal(sha256(prior),"4061a37091bdeadeb9328c96ec47f392b2123b1723bf28111e49926a9c397c42");
	const previous=JSON.parse(prior);
	assert.equal(previous.family,"ticket");
	assert.equal(previous.positions.length,52);
	const positions=all.filter(id=>!previous.positions.includes(id));
	assert.equal(positions.length,44);
	assert.ok(positions.every(id=>repaired.fields.positions.includes(id)&&/^(?:java|kotlin|dotnet)\//u.test(id)));
	return {historical: JSON.parse(earlier),repaired,controls: JSON.parse(control).rows,positions};
}

/**
 * The exchange application records nine checkpoints, including native lease
 * counts while delegates are held and after the application thread exits.
 *
 * @param observation - Verified outcome from the corresponding .NET caller.
 * @param observation.baseline - Live owners before the application retains any delegates.
 * @param observation.held - Owners while the application holds all delegates.
 * @param observation.closed - Remaining owners after the application thread exits.
 */
export function ticketLeaseOutput({baseline,held,closed})
{
	return JSON.stringify({
		baseline,expired: baseline,held,forward: baseline,nested: baseline
		, ticket42: baseline,ticket71: baseline,fresh: baseline
		, afterThreadExit: closed
	})+"\n";
}

/**
 * Reconstruct every archive, program, resolver and observed result. Keep the
 * independent downstream builds separate from the original compiler outputs.
 *
 * @param source - Report reader or retained comparison to reverify.
 */
export async function ticketFieldAudit(source)
{
	const data=await ticketFieldInputs(),reports={},full=typeof source==="function";
	for(const mode of ["historical","repaired"])for(const route of ["ordinary","reviewed"])
	{
		const name="ticket-fields-"+mode+"-"+route,parent=data[mode];
		const actual=full?await source(name):null;
		const binaries=full?actual.binaries:source.reports[name].binaries;
		assert.deepEqual(Object.keys(binaries).sort(),["dotnet","exchange","java","kotlin"]);
		for(const id of Object.values(binaries))assert.match(id,/^[a-f0-9]{64}$/u);
		assert.equal(new Set(Object.values(binaries)).size,4);
		const expected={parent: hash(parent),route,receipt: parent.packed[route].receipt,binaries};
		for(const group of ["jvm","dotnet"])
		{
			const record=mode==="historical"?data.controls[route][group]:parent.fields.reports[group];
			const {archive,resolution,facts}=record.rows[route];
			const hosts={};
			for(const [host,{program,runs,compiled}] of Object.entries(facts))
			{
				if(group==="jvm")assert.equal(binaries[host],compiled,name+" "+host+" class");
				hosts[host]={program,runs};
			}
			expected[group]={archive,resolution,hosts,image: group==="jvm"?recursiveJvmRuntimeImage:recursiveNugetImage};
		}
		const app=parent.callers.dotnet.facts[route].dotnet;
		const output=ticketLeaseOutput(app.observations);
		expected.dotnet.hosts.exchange={program: app.hostFacts.client,runs: [output,output]};
		if(full)assert.deepEqual(actual,expected,name);
		reports[name]={binaries,observed: hash(expected)};
	}
	const receipt={family: "ticket-fields",positions: data.positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

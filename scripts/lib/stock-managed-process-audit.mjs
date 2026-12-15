/** @file Replay all managed proof or signature reports without discarding path-dependent deployment hashes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedManagedProof} from "./repaired-managed-proof-inventory.mjs";
import {installedManagedSignatures} from "./repaired-managed-signature-inventory.mjs";

const hash=value=>sha256(canonicalJson(value));
const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
const clients=app=>app.installs.flatMap(({clients: {dotnet}})=>dotnet?dotnet.results??[dotnet]:[]);

/**
 * Compare whole application reports, recording rather than erasing the local deployment digests.
 *
 * @param family - Proof erasure or bounded/default signatures.
 * @param source - Full fresh client reader during collection, retained receipt during offline verification.
 */
export async function managedProcessAudit(family,source)
{
	assert.ok(["proof","signatures"].includes(family));
	const proof=family==="proof",full=typeof source==="function",reports={};
	const positions=await (proof?installedManagedProof:installedManagedSignatures)(read,new Set());
	const check=async(name,original)=>{
		const expected=structuredClone(original),traces=clients(expected);
		const fresh=full?await source(name):null;
		const deployed=full?clients(fresh).map(c=>c.deployed):source.reports[name].deployed;
		assert.equal(deployed.length,traces.length,name);
		for(const [i,trace] of traces.entries())
		{
			assert.match(deployed[i],/^[a-f0-9]{64}$/u);
			trace.deployed=deployed[i];
		}
		if(full)assert.deepEqual(fresh,expected,name);
		reports[name]={parent: hash(original),deployed,report: hash(expected)};
	};
	for(const group of ["dotnet","jvm"])
	{
		if(proof)
		{
			const {releases}=JSON.parse(await read("managed-proof-"+group+".json"));
			for(const [key,value] of Object.entries(releases))await check("proof-"+key+"-"+group,value.application);
			continue;
		}
		for(const suite of ["direct-fin","defaults","dependent"])
		{
			const stem="managed-"+suite+"-";
			const {applications}=JSON.parse(await read(stem+"install-controls.json"));
			const {repaired}=JSON.parse(await read(stem+group+"-installs.json"));
			await check("sig-control-"+suite+"-"+group,applications[group]);
			await check("sig-repaired-"+suite+"-"+group,repaired.application);
		}
	}
	const receipt={family,positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

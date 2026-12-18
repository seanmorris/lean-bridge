/** @file Separate locally compiled debug artifacts from the package and the runtime actually deployed. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrPacketControls,repairedClrPacketCases} from "./stock-clr-packet-installs.mjs";
import {installedManagedNullReceipt} from "./repaired-managed-null-inventory.mjs";

const generated=["Consumer.dll","Consumer.pdb"];
const hash=value=>sha256(canonicalJson(value));

/**
 * Compare the original and moved applications. Only the two local debug outputs may change.
 *
 * @param before - Full manifest of the first isolated deployment.
 * @param after - Full manifest from an independent consumer directory.
 */
export function compareNugetDeployments(before,after)
{
	const expected=structuredClone(before);
	for(const trace of [before,after])
	{
		assert.equal(hash(trace.deployment),trace.deployed);
		for(const name of generated)
		{
			const file=trace.deployment[name];
			assert.deepEqual(Object.keys(file).sort(),["bytes","sha256"]);
			assert.ok(Number.isSafeInteger(file.bytes)&&file.bytes>0);
			assert.match(file.sha256,/^[a-f0-9]{64}$/u);
		}
	}
	assert.equal(before.deployment["Consumer.dll"].bytes,after.deployment["Consumer.dll"].bytes);
	for(const path of generated)expected.deployment[path]=after.deployment[path];
	expected.deployed=hash(expected.deployment);
	assert.deepEqual(after,expected);
}

/**
 * Bind every call to its pinned release, retaining the real deployment digests and the absolute path control.
 *
 * @param baseline - Original HostNull receipt with only the deployment digest.
 * @param audit - Full fresh report and three independent builds per route.
 */
export function checkNugetPathControl(baseline,audit)
{
	const expected=structuredClone(baseline),traces={};
	assert.deepEqual(Object.keys(audit.deployments).sort(),["ordinary","reviewed"]);
	for(const row of expected.rows)
	{
		const runs=audit.deployments[row.route];
		assert.equal(runs.length,3);
		const [first,repeated,moved]=runs;
		assert.deepEqual(first,repeated);compareNugetDeployments(first,moved);
		for(const name of generated)assert.notEqual(first.deployment[name].sha256,moved.deployment[name].sha256);
		const {deployment,...local}=first;
		assert.deepEqual(Object.keys(deployment).sort(),[
			...generated,"Consumer.deps.json","Consumer.runtimeconfig.json"
			, "LeanBridge.HostNullDemo.dll",...Object.keys(row.local.native)
		].sort());
		for(const [name,entry] of Object.entries(row.local.native))assert.deepEqual(deployment[name],entry);
		assert.equal(deployment["LeanBridge.HostNullDemo.dll"].sha256,row.local.api);
		row.local.deployed=local.deployed;assert.deepEqual(local,row.local);
		traces[row.route]=runs.map(r=>({deployed: r.deployed,report: hash(r),deployment: r.deployment}));
	}
	assert.deepEqual(audit.record,expected);
	return {baseline: hash(baseline),record: hash(expected),traces};
}

const baseline=async file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));
const repairedPins={
	aliases: "9837969c4b4ca8a23dc8177b513d0b484112893a0d8cca31cf5c1aafbbe128de"
	, variants: "28313b960bc9b94ab2deb3c5c3dc9c1776dc7ff594777e7b6211e22cdb197004"
};

/**
 * Bind the full fresh records to their original archived receipts. Store only the manifests needed
 * to reconstruct changed deployment digests; no original package field may be replaced.
 *
 * @param source - Full audit records during collection or the retained deltas during offline replay.
 * @param full - True when comparing against full scratch reports.
 */
export async function nugetPathAudit(source,full=false)
{
	const old=await baseline("dotnet-host-null"),original=JSON.parse(old);
	await installedManagedNullReceipt(old,"dotnet",new Set());
	let audit=source.hostNull;
	if(!full)
	{
		const record=structuredClone(original),deployments={};
		for(const row of record.rows)
		{
			const {route,local}=row;
			deployments[route]=audit.traces[route].map(({deployed,deployment})=>({...local,deployed,deployment}));
			local.deployed=deployments[route][0].deployed;
		}
		audit={record,deployments};
	}
	const hostNull=checkNugetPathControl(original,audit),packets={};
	for(const suite of Object.keys(clrPacketControls))
	{
		const pair={};
		for(const mode of ["control","installs"])
		{
			const key="nuget-packets-"+suite+"-"+mode,bytes=await baseline(key);
			assert.equal(sha256(bytes),(mode==="control"?clrPacketControls:repairedPins)[suite]);
			const parent=JSON.parse(bytes),fresh=structuredClone(parent),manifests={};
			for(const [route,stock] of Object.entries(parent.stock))
			{
				const manifest=full?source.packets[key].stock[route].deployment:source.packets[key].manifests[route];
				manifests[route]=manifest;
				fresh.stock[route]={...stock,deployment: manifest,deployed: hash(manifest)};
				compareNugetDeployments(stock,fresh.stock[route]);
			}
			if(full)assert.deepEqual(fresh,source.packets[key]);
			packets[key]={parent: sha256(bytes),manifests,report: hash(fresh)};
			pair[mode]=parent;
		}
		repairedClrPacketCases(pair.control,pair.installs,new Set());
	}
	const result={hostNull,packets};
	if(!full)assert.deepEqual(result,source);
	return result;
}

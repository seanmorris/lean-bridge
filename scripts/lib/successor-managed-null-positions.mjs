/** @file Accept nullable calls only after both NuGet builds and an independent restore ran the moved public application. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {managedPositions,managedRoutes,stockNullNuget} from "./candidate-managed-null-origin.mjs";
import {checkManagedNullObservation} from "./candidate-managed-null-route.mjs";

const sum=v=>sha256(canonicalJson(v)),hash=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Distinguish information that must agree across hosts (package, API and values) from
 * host/build-specific hashes (the installed SDK, build paths and the compiled consumer).
 *
 * @param r - Independently reconstructed release and executions.
 */
export function successorNugetNullPositions(r)
{
	const {hosted: h}=r,origin=stockNullNuget;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.group],[1,"stock-managed-host-null-execute",successorNpmProduct,origin.verifier,"dotnet"]);
	assert.deepEqual([h.run,h.job,h.attempt,h.conclusion],[origin.run,origin.job,1,"success"]);hash(r.log);
	return installedNugetNullRows(r);
}
/**
 * Validate the real installations; the caller must separately authenticate the producer and uploads.
 *
 * @param r - Installation evidence for the selected release.
 */
export function installedNugetNullRows(r)
{
	const h=r.hosted;
	assert.deepEqual(Object.keys(h.uploads).sort(),managedRoutes);assert.notEqual(h.uploads.ordinary.id,h.uploads.reviewed.id);
	assert.deepEqual(r.rows.map(v=>v.route),managedRoutes);const keys=[];
	for(const row of r.rows)
	{
		const {inputs,facts,embedded,observations,archive,archiveSha512,route,builds,stock,local}=row,caller=inputs["tests/fixtures/host-null-consumers/dotnet.cs"],u=h.uploads[route];
		assert.ok([u.id,u.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(u.bytes<=96*2**20);assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.equal(row.comparison,sum({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,group: "dotnet",route,profiles: ["dotnet"],inputs,builds: builds.map(b=>({...b,facts}))}));
		assert.deepEqual(builds.map(b=>b.pass),["first","second"]);assert.equal(observations.length,2);assert.deepEqual(Object.keys(stock).sort(),["first","second"]);
		const lib="lib/net8.0/LeanBridge.HostNullDemo.dll",line="host-null-dotnet:22\n";assert.deepEqual(Object.keys(embedded.apis),[lib]);
		assert.deepEqual(embedded.positions,managedPositions);assert.match(archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
		for(const [i,b] of builds.entries())
		{
			const v=stock[b.pass];assert.equal(sum(v),b.named);const obs=observations[i];assert.equal(obs.length,1);
			checkManagedNullObservation(obs[0],"dotnet","dotnet",caller,embedded);assert.equal(v.host,obs[0].interpreterSha256);
		}
		const check=v=>{
			assert.deepEqual([v.archive,v.caller,v.api,v.receipt,v.files,v.first,v.relocated],[archive,caller,embedded.apis[lib],embedded.packageReceipt,embedded.fileSet,line,line]);
			assert.match(v.sdk.version,/^8\.0\.\d+$/u);assert.deepEqual(v.sdk,{version: v.sdk.version,rollForward: "disable",allowPrerelease: false});hash(v.host);hash(v.deployed);
			const name="HostNullDemo.Api",range=v.resolved.requested[name];assert.ok(["[1.0.0]","[1.0.0, 1.0.0]"].includes(range));
			assert.deepEqual(v.resolved,{requested: {[name]: range},resolved: name+"/1.0.0",compile: lib,runtime: lib,archiveSha512,feed: "prepared-only"});
		};
		for(const v of [stock.first,stock.second,local])check(v);
		assert.deepEqual(stock.first.sdk,stock.second.sdk);assert.deepEqual(stock.first.resolved,stock.second.resolved);
		for(const pos of managedPositions)keys.push(["dotnet","host-null",route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
	}
	const [a,b]=r.rows;assert.equal(a.runtimeIdentity,b.runtimeIdentity);assert.deepEqual(a.inputs,b.inputs);
	assert.equal(a.embedded.review,null);assert.equal(b.embedded.review,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");assert.notEqual(a.archive,b.archive);
	for(const key of ["receipt","tree","model","binding"])assert.notEqual(a.facts[key],b.facts[key]);return keys.sort();
}

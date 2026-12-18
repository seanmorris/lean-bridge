/** @file Reconcile the original nullable JVM packages, both resolved deployments and the independent consumer. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {managedPositions,managedRoutes,stockNullMavenVerifier} from "./candidate-managed-null-origin.mjs";
import {checkManagedNullObservation} from "./candidate-managed-null-route.mjs";
import {checkNullMavenDeployment} from "./successor-managed-null-maven.mjs";

const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u);
export const mavenNullReceiptDigest="8f1d58810700d0b8a6314e2c8d5a09ad7323825871e0c4edb584e15ced551765";
/**
 * Admit only the two original Maven releases, after reconciling their runtime with NuGet.
 *
 * @param record - Independently replayed Maven receipt.
 * @param netRows - Route rows from the authenticated NuGet receipt.
 */
export function admittedMavenNullPositions(record,netRows)
{
	assert.deepEqual(record.hosted.uploads,{
		ordinary: {id: 16610060091,bytes: 51478619,digest: "sha256:38e7215ec6d0920c8b74a8d6e1da1e12865900126cc10b04cf6af4ab819439b7"}
		, reviewed: {id: 16609651059,bytes: 51482150,digest: "sha256:3a7d6825f693055db0d03538d680179d9401adc68529d70ec1fba555c23062a9"}
	});
	assert.equal(record.log,"83f039c180acab465b4898bc512478b2b8f5a2b384cf22bb39a5c0d6de2441bb");
	const positions=successorMavenNullPositions(record,{verifier: stockNullMavenVerifier,run: 48956531018,job: 150575738463});
	checkManagedNullParity(record.rows,netRows);return positions;
}
/**
 * Match each route to its logged comparison and original first-attempt upload before
 * interpreting any consumer results. The expected origin is supplied independently of the receipt.
 *
 * @param r - Complete independently reconstructed release record.
 * @param origin - Authenticated producer commit, run and job.
 */
export function successorMavenNullPositions(r,origin)
{
	const {hosted}=r;
	assert.equal(origin.verifier,stockNullMavenVerifier);
	assert.ok([origin.run,origin.job].every(n=>Number.isSafeInteger(n)&&n>0));
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.group],[1,"stock-managed-host-null-execute",successorNpmProduct,origin.verifier,"jvm"]);
	assert.deepEqual([hosted.run,hosted.job,hosted.attempt,hosted.conclusion],[origin.run,origin.job,1,"success"]);hash(r.log);
	assert.deepEqual(Object.keys(hosted.uploads).sort(),managedRoutes);assert.notEqual(hosted.uploads.ordinary.id,hosted.uploads.reviewed.id);
	for(const row of r.rows)
	{
		const {route,facts,inputs,builds}=row,upload=hosted.uploads[route];
		assert.ok([upload.id,upload.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(upload.bytes<=96*2**20);assert.match(upload.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.equal(row.comparison,sha256(canonicalJson({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,group: "jvm",route,profiles: ["java","kotlin"],inputs,builds: builds.map(b=>({...b,facts}))})));
	}
	return installedMavenNullRows(r.rows);
}
/**
 * Derive twenty possible installed cases from two real JVM facades. This function does not
 * authenticate the producer: the outer admission gate must pin the original Actions run and uploads.
 *
 * @param rows - Route receipts independently rebuilt from both original release ZIPs.
 */
export function installedMavenNullRows(rows)
{
	assert.deepEqual(rows.map(r=>r.route),managedRoutes);const profiles=["java","kotlin"],ids=[];
	for(const row of rows)
	{
		const {route,builds,observations,stock,inputs,facts,archive,embedded}=row;
		assert.deepEqual(builds.map(b=>b.pass),["first","second"]);assert.deepEqual(Object.keys(stock).sort(),["first","second"]);
		assert.equal(observations.length,2);assert.deepEqual(embedded.positions,managedPositions);hash(embedded.packageReceipt);hash(embedded.fileSet);
		const pom=facts.artifacts["archives/host-null-demo-1.0.0.pom"];hash(pom);assert.equal(archive,facts.artifacts["archives/host-null-demo-1.0.0.jar"]);
		const callers={java: inputs["tests/fixtures/host-null-consumers/java.java"],kotlin: inputs["tests/fixtures/host-null-consumers/kotlin.kt"]};
		assert.deepEqual(callers,{java: "cd651f2c6f88f504e454de6e50d6e854e1c43c6c651f2f0dd874aeaf786f8e01",kotlin: "fd4f890be8b4b0713d9c8b87d1705be3d67092753eed3afb68221a7e213a4c62"});
		assert.deepEqual(Object.keys(embedded.apis).sort(),["org/leanbridge/host_null_demo/Api.class","org/leanbridge/host_null_demo/kotlin/Api.class"]);
		for(const [i,b] of builds.entries())
		{
			const original=stock[b.pass];assert.equal(sha256(canonicalJson(original)),b.named);assert.deepEqual(observations[i].map(o=>o.profile),profiles);
			for(const obs of observations[i])
			{
				checkManagedNullObservation(obs,"jvm",obs.profile,callers[obs.profile],embedded);
				assert.equal(original.versions.java,obs.interpreterSha256);
			}
		}
		for(const deployment of [stock.first,stock.second,row.local])checkNullMavenDeployment(deployment,archive,pom,callers,embedded.apis);
		assert.deepEqual(stock.first,stock.second);
		for(const p of profiles)
		{
			assert.deepEqual(row.local.profiles[p].resolved,stock.first.profiles[p].resolved);
			assert.deepEqual(row.local.profiles[p].relocated,stock.first.profiles[p].relocated);
			for(const pos of managedPositions)ids.push([p,"host-null",route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
		}
	}
	const [a,b]=rows;assert.deepEqual(a.inputs,b.inputs);assert.equal(a.runtimeIdentity,b.runtimeIdentity);
	assert.equal(a.embedded.review,null);assert.equal(b.embedded.review,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");
	for(const k of ["tree","binding","model","receipt"])assert.notEqual(a.facts[k],b.facts[k]);assert.notEqual(a.archive,b.archive);
	assert.equal(new Set(ids).size,20);return ids.sort();
}

/**
 * Compare the native code actually shipped inside each package, not the host-specific
 * wrapper or package hash. The public .NET, Java and Kotlin callers use the same Lean source.
 *
 * @param jvm - JVM rows whose package members have been verified.
 * @param dotnet - Corresponding independently authenticated NuGet rows.
 */
export function checkManagedNullParity(jvm,dotnet)
{
	const commonInputs=["HostNullDemo.lean","lakefile.toml","lean-toolchain","package.json"].map(n=>"tests/fixtures/onboarding/host-null/"+n);
	const leaves=runtime=>{
		const files=Object.entries(runtime).map(([path,value])=>[path.split("/").at(-1),value]);
		assert.equal(new Set(files.map(([name])=>name)).size,files.length);assert.equal(files.length,4);
		for(const [,value] of files)hash(value);
		const named=Object.fromEntries(files);assert.ok(["libhost_null_demo.so","liblean_bridge_native.so","libleanshared.so"].every(name=>Object.hasOwn(named,name)));
		assert.equal(files.filter(([n])=>/^libcomponent_[a-f0-9]+\.so$/u.test(n)).length,1);return named;
	};
	for(const rows of [jvm,dotnet])assert.deepEqual(rows.map(r=>r.route),managedRoutes);
	for(const [i,r] of jvm.entries())
	{
		const peer=dotnet[i];hash(peer.runtimeIdentity);assert.equal(r.runtimeIdentity,peer.runtimeIdentity);
		for(const path of commonInputs)
		{hash(peer.inputs[path]);assert.equal(r.inputs[path],peer.inputs[path]);}
		assert.deepEqual(r.embedded.positions,managedPositions);assert.deepEqual(r.embedded.positions,peer.embedded.positions);
		assert.equal(r.embedded.review,peer.embedded.review);assert.deepEqual(leaves(r.embedded.runtime),leaves(peer.embedded.runtime));
	}
}

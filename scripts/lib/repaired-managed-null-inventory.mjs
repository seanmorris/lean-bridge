/** @file Join the actual repaired compiler calls to the two host releases and their independent install controls. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedNullVerifier,managedProfiles,managedRoutes} from "./candidate-managed-null-origin.mjs";
import {hostNullArities,hostNullProjection,hostNullReviewedIr} from "../../tests/helpers/host-null-fixture.mjs";
import {admittedMavenNullPositions,checkManagedNullParity,installedMavenNullRows,mavenNullReceiptDigest} from "./successor-managed-null-maven-positions.mjs";
import {installedNugetNullRows,successorNugetNullPositions} from "./successor-managed-null-positions.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
const oldDotnet="f660348311d020a8ef0740e28a4e556f49ae4126500f327f0f084c4e6defad92";
const earlier=async(group,pin)=>{
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/"+group+"-host-null-hosted.json",import.meta.url));assert.equal(sha256(raw),pin);return JSON.parse(raw);
};
const sum=v=>sha256(canonicalJson(v));
export const repairedManagedNullJobs={
	jvm: {run: 49046022092,job: 150863507331}
	, dotnet: {run: 49046610218,job: 150865429842}
};
export const repairedManagedNullPins={
	jvm: {receipt: "2f99a59ac10de7c7d6b04580054ecf377cb4eec5a98d8564aa75c16be826af94",log: "5786ff5c7139780c5ae6e799d58893e50bb46dbd842e04fec9912cad07c74a53"}
	, dotnet: {receipt: "b17f783555d7833751cc057acbc0007eb9b32a5a11009852bacab5b0b39912a8",log: "75f494eb2e450ff665043594b1177acf01b79979fca48fb9c0ab0e76d2ac3061"}
};
/**
 * Check the managed HostNull receipt against its producer and installation records.
 *
 * @param raw - Unparsed bytes of the retained receipt.
 * @param group - Managed host and suite selected for this replay.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedManagedNullReceipt(raw,group,existing)
{
	const pin=repairedManagedNullPins[group];assert.equal(sha256(raw),pin.receipt);
	return qualifyManagedNullReplay(JSON.parse(raw),group,{...repairedManagedNullJobs[group],log: pin.log},existing);
}
/**
 * Collect disjoint HostNull positions from the managed host releases.
 *
 * @param read - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedManagedNullBatch(read,existing)
{
	const receipts={},ids=[];
	for(const group of Object.keys(repairedManagedNullPins))
	{
		const raw=await read(group+"-host-null.json");
		ids.push(...await installedManagedNullReceipt(raw,group,new Set([...existing,...ids])));receipts[group]=JSON.parse(raw);
	}
	checkManagedNullParity(receipts.jvm.rows,receipts.dotnet.rows);assert.equal(ids.length,30);return ids;
}
const netImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Verify the recorded host, build and deployment roots for one nullable client.
 *
 * @param c - Recorded compiler and consumer capture.
 * @param group - Managed host and suite selected for this replay.
 * @param row - Expected record for this host and author route.
 * @param roots - Installation roots used to check isolation.
 */
export function checkManagedNullCapture(c,group,row,roots)
{
	const target=group==="jvm"?"maven":"nuget",name=group==="jvm"?"org.leanbridge:host-null-demo":"HostNullDemo.Api";
	const review=hostNullReviewedIr(),ordinary=row.route==="ordinary";
	const config={
		schemaVersion: 1
		, modules: ["HostNullDemo"]
		, hostProjections: [hostNullProjection]
		, targets: {[target]: {name,version: "1.0.0"}}
		,
		...ordinary?{exports: review.declarations.map(d=>d.source.declaration),arities: hostNullArities}:{}};
	assert.ok(Object.hasOwn(managedProfiles,group)&&managedRoutes.includes(row.route));
	assert.deepEqual(c,{
		author: c.author
		, output: c.output
		, route: row.route
		, targets: [target]
		, cache: {policy: "off",directory: null}
		, tree: row.facts.tree
		, model: row.facts.model
		, binding: row.facts.binding
		, receipt: row.facts.receipt
		, runtime: row.runtimeIdentity
		, config: sum(config)
		, review: ordinary?null:sum(review)});
	assert.equal(c.review,row.embedded.review);
	for(const k of [c.author,c.output])
	{assert.match(k,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(k));roots.add(k);}
}
/**
 * Qualify nullable argument and result evidence against the managed producer identity.
 *
 * @param r - Receipt for the repaired release.
 * @param group - Managed host and suite selected for this replay.
 * @param origin - Expected producer and installation identities.
 * @param existing - Positions already credited by other release receipts.
 */
export async function qualifyManagedNullReplay(r,group,origin,existing)
{
	assert.ok(["jvm","dotnet"].includes(group));const jvm=group==="jvm",priorNet=await earlier("dotnet",oldDotnet),priorJvm=await earlier("jvm",mavenNullReceiptDigest);
	const historical=jvm?admittedMavenNullPositions(priorJvm,priorNet.rows):successorNugetNullPositions(priorNet);
	const old=jvm?priorJvm:priorNet;assert.deepEqual([r.candidate,r.verifier,r.scope,r.group,r.schemaVersion],
		[workshopPackageProduct,repairedNullVerifier,"repaired-stock-managed-host-null-execute",group,1]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.conclusion,r.log],[origin.run,origin.job,1,"success",origin.log]);
	assert.match(r.log,/^[a-f0-9]{64}$/u);assert.deepEqual({run: origin.run,job: origin.job},repairedManagedNullJobs[group]);
	assert.deepEqual(Object.keys(r.hosted.uploads).sort(),managedRoutes);assert.deepEqual(r.rows.map(v=>v.route),managedRoutes);
	assert.notEqual(r.hosted.uploads.ordinary.id,r.hosted.uploads.reviewed.id);
	const roots=new Set();for(const [i,row] of r.rows.entries())
	{
		const prev=old.rows[i],route=row.route;
		assert.deepEqual([route,row.facts,row.archive,row.runtimeIdentity,row.embedded],[prev.route,prev.facts,prev.archive,prev.runtimeIdentity,prev.embedded]);
		const helper="tests/helpers/copied-fixture-install.mjs";assert.equal(prev.inputs[helper],"625e746164ec27fab4cf42b95e82967a9fafabdc9623a3be30b28e540fcca83c");
		assert.deepEqual(row.inputs,{...prev.inputs,[helper]: "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"});
		const upload=r.hosted.uploads[route];assert.notEqual(upload.id,old.hosted.uploads[route].id);
		for(const n of [upload.id,upload.bytes])assert.ok(Number.isSafeInteger(n)&&n>0);assert.ok(upload.bytes<=96*2**20);assert.match(upload.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.deepEqual(row.builds.map(b=>b.pass),["first","second"]);for(const b of row.builds)checkManagedNullCapture(b.capture,group,row,roots);
		assert.equal(row.comparison,sum({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,group,route,profiles: managedProfiles[group],inputs: row.inputs,builds: row.builds.map(b=>({...b,facts: row.facts}))}));
		if(jvm)for(const p of managedProfiles.jvm)
		{
			const now=row.local.profiles[p],before=prev.local.profiles[p];assert.equal(now.image,recursiveJvmRuntimeImage);
			for(const k of ["caller","probe","resolved","first","relocated"])assert.deepEqual(now[k],before[k]);
		}else
		{
			assert.deepEqual([row.local.image,row.local.version,row.local.sdk.version,row.local.runtime],[netImage,"8.0.30","8.0.424",row.runtimeIdentity]);
			assert.deepEqual(Object.fromEntries(Object.entries(row.local.native).map(([p,f])=>{assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>0);return [p,f.sha256];})),row.embedded.runtime);
			for(const k of ["caller","api","receipt","resolved","first","relocated"])assert.deepEqual(row.local[k],prev.local[k]);
		}
	}
	assert.equal(roots.size,8);checkManagedNullParity(jvm?r.rows:priorJvm.rows,jvm?priorNet.rows:r.rows);
	const ids=jvm?installedMavenNullRows(r.rows):installedNugetNullRows(r);assert.deepEqual(ids,historical);
	for(const id of ids)assert.ok(!existing.has(id),id);return ids;
}

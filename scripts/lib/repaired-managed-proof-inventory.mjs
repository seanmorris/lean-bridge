/** @file Qualify only the argument and signature of original managed clients installed from both releases. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedProofCallers,managedProofNegatives,managedProofTest,managedProofTrees} from "./managed-proof-acceptance.mjs";
import {directProofErasureManagedDiagnosticPattern,directProofErasureManagedGroups} from "../../tests/helpers/direct-proof-erasure-managed-report.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {signatureImage} from "./repaired-signature-applications.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const routes=["ordinary","reviewed"],repo=fileURLToPath(new URL("../..",import.meta.url));
const hash=o=>sha256(canonicalJson(o)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const origins={
	earlier: {
		product: successorNpmProduct
		, job: 150912294933
		, log: "038e46a7c06ec0422a5742783eb25ac821cd64cf1f3d6a63c4f94e1c61fcba0b"
		, dotnet: [16653557688,102838494,"db491dd40f8daac5ca1f679aca9aa35bbf3c8d58e32bd3605e15ab1d54a9b7d9"]
		, jvm: [16654311226,102892662,"fe1ee2f9dc6fa459280ef99a1b788795c6f70ed61517f33c61336a00382af0fd"]}
	, repaired: {
		product: workshopPackageProduct
		, job: 150912294689
		, log: "39db1ae863e614b84ef0a3707fde74ac56a858fb87dd3ff42ee15d4ff77fd1c9"
		, dotnet: [16654027965,102838492,"81379bf0df69f9ee8486aeedce763cf8dfb100193096821b8e11f21eec308662"]
		, jvm: [16654222073,102892662,"d4bb64751b36d595d7c4c565c5df21275e8b370beaa9fb3041c899643fc9020b"]}
};
// Captured from the four successful "paired" lines in the two authenticated job logs.
const publishedComparisons={
	earlier: {dotnet: "17c5ddadf633e30cf77861a380bb98e7fef2ffa3b87d921dc4183f84893e307c",jvm: "ff71edc8b30da952349cb6028eb10fe535ab375b02a8a709829b8258cee710e2"}
	, repaired: {dotnet: "bb300122dcce741f65f3f9ebfd8457ab80c4062003bead2966187e4221927ca8",jvm: "df2bea7b9bef72a895707bf24b58865db3cd6f51b4688f1f7c8e13c834c6e71c"}
};
/**
 * Check a managed proof client against the release it restored and its forbidden operation.
 *
 * @param profile - Selected host and toolchain profile.
 * @param trace - Observed output and installed file hashes from the managed client.
 * @param build - Producer record for the installed package.
 * @param negativeSource - Hash of the forbidden operation exercised by the negative test.
 */
function stockClient(profile,trace,build,negativeSource)
{
	const expected="direct-proof-"+profile+":1005\n",pin=managedProofCallers[profile][1];
	const {negative}=trace;
	assert.deepEqual([negative.exit,negative.source],[1,sha256(negativeSource)]);
	assert.match(negative.diagnostic,directProofErasureManagedDiagnosticPattern(profile));
	if(profile!=="dotnet")
	{
		assert.deepEqual([trace.source,trace.image,trace.installed,trace.relocated],[pin,recursiveJvmRuntimeImage,expected,expected]);
		checkRepairedMavenResolution("directprooferasure",trace.resolution,...build.archives.map(a=>a.sha256));
		return;
	}
	assert.deepEqual([trace.caller,trace.image,trace.first,trace.relocated,trace.archive,trace.runtime,trace.version],
		[pin,signatureImage,expected,expected,build.archives[0].sha256,build.runtime,"8.0.30"]);
	assert.deepEqual(trace.sdk,{version: "8.0.424",allowPrerelease: false,rollForward: "disable"});
	for(const k of ["files","receipt","api","host","deployed"])digest(trace[k]);
	const name="DirectProofErasure.Api",lib="lib/net8.0/LeanBridge.Directprooferasure.dll";
	const {archiveSha512,requested,...rest}=trace.resolved;assert.match(archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
	assert.deepEqual(Object.keys(requested),[name]);assert.ok(["[1.0.0]","[1.0.0, 1.0.0]"].includes(requested[name]));
	assert.deepEqual(rest,{resolved: name+"/1.0.0",compile: lib,runtime: lib,feed: "prepared-only"});
	const base="runtimes/linux-x64/native/",members=Object.keys(trace.native);
	const components=members.filter(f=>/^runtimes\/linux-x64\/native\/libcomponent_[a-f0-9]{20}\.so$/u.test(f));
	assert.equal(components.length,1);
	assert.deepEqual(members.sort(),[components[0],...["libdirectprooferasure.so","liblean_bridge_native.so","libleanshared.so"].map(f=>base+f)].sort());
	for(const [p,f] of Object.entries(trace.native))
	{assert.ok(p.startsWith(base));digest(f.sha256);assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>0);}
}
/**
 * Identify proof-erased arguments and signatures verified by both managed clients.
 *
 * @param group - Managed package family under review.
 * @param pair - Paired producer and application records for the original and repaired releases.
 * @param existing - Public positions already verified by other receipts.
 */
export function managedProofPositions(group,pair,existing)
{
	assert.ok(Object.hasOwn(directProofErasureManagedGroups,group));const profiles=directProofErasureManagedGroups[group],n=profiles.length;
	assert.deepEqual(Object.keys(pair).sort(),["earlier","repaired"]);
	for(const [kind,origin] of Object.entries(origins))
	{
		const {producer,application}=pair[kind],{hosted,comparison,...c}=producer,{product,job,log}=origin;
		const [upload,bytes,archive]=origin[group];
		assert.deepEqual(hosted,{run: 49060995977,attempt: 1,job,log,upload,bytes,digest: "sha256:"+archive});
		assert.deepEqual([c.product,c.group,c.test,c.verifier,comparison],[product,group,managedProofTest,"3fdb4c840ce41227e7b4f0168beeb17b2eaa0ab5",hash(c)]);
		assert.equal(comparison,publishedComparisons[kind][group]);
		assert.deepEqual([application.scope,application.group,application.product,application.producer,application.hosted],
			["installed-proof-free-managed-signature",group,product,hash(producer),hosted]);
		assert.deepEqual(c.rows.map(r=>r.route),routes);assert.deepEqual(application.installs.map(r=>r.route),routes);
		const negatives=managedProofNegatives(execFileSync("git",["-C",repo,"show",product+":tests/direct-proof-erasure-managed-installed.test.mjs"])),roots=new Set();
		for(const [i,row] of c.rows.entries())
		{
			const {route}=row,app=application.installs[i];digest(row.report);digest(row.tap);
			assert.deepEqual([row.group,row.summary],[group,{group,route,producerCommit: product,profiles,checks: 1005*n,executions: 2*n,rejectedProofArguments: n}]);
			assert.equal(row.builds.length,2);
			for(const b of row.builds)
			{
				assert.deepEqual([b.route,b.tree,b.targets,b.cache],[route,managedProofTrees[group][route],[group==="jvm"?"maven":"nuget"],{policy: "off",directory: null}]);
				for(const k of ["binding","model","config","runtime","receipt","author","output"])digest(b[k]);
				if(route==="ordinary")assert.equal(b.review,null);else digest(b.review);
				for(const root of [b.author,b.output])
				{assert.ok(!roots.has(root),"reused compiler root");roots.add(root);}
				assert.deepEqual([b.receipt,b.archives],[app.receipt,app.archives]);
				assert.deepEqual(b.archives.map(a=>a.path),group==="jvm"?["archives/directprooferasure-1.0.0.jar","archives/directprooferasure-1.0.0.pom"]:["archives/DirectProofErasure.Api.1.0.0.nupkg"]);
				for(const a of b.archives)
				{digest(a.sha256);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);}
			}
			assert.deepEqual(relocatedBuildFacts(row.builds[0]),relocatedBuildFacts(row.builds[1]));
			assert.deepEqual(Object.keys(app.clients).sort(),profiles);
			for(const p of profiles)stockClient(p,app.clients[p],row.builds[0],negatives[p]);
		}
		assert.equal(roots.size,8);assert.notEqual(application.installs[0].receipt,application.installs[1].receipt);
	}
	for(const i of [0,1])
	{
		const old=pair.earlier.producer.rows[i],now=pair.repaired.producer.rows[i];
		const {archives: oldArchives,receipt: oldReceipt,...oldBuild}=relocatedBuildFacts(old.builds[0]),{archives,receipt,...build}=relocatedBuildFacts(now.builds[0]);
		assert.deepEqual(build,oldBuild,"compiler inputs or runtime differs");
		if(group==="jvm")assert.deepEqual([archives,receipt],[oldArchives,oldReceipt]);
		for(const p of profiles)
		{
			const a=pair.earlier.application.installs[i].clients[p],b=pair.repaired.application.installs[i].clients[p];
			if(p==="dotnet")
			{
				const stable=(c,record)=>{
					const {api,receipt,archive,resolved: {archiveSha512,...resolution},deployed,...rest}=c;
					digest(deployed);
					const stamp=record.assemblyStamps[i];for(const k of ["api","metadata","receipt"])digest(stamp.normalized[k]);
					assert.deepEqual(stamp,{api,receipt,archive,archiveSha512,normalized: stamp.normalized});
					return {resolution,...rest,...stamp.normalized};
				};
				assert.deepEqual(stable(b,pair.repaired),stable(a,pair.earlier));
			}else assert.deepEqual(b,a);
		}
	}
	const positions=profiles.flatMap(p=>["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","signature"].map(s=>[p,"proof",r,s].join("/"))));
	for(const k of positions)assert.ok(!existing.has(k),"already credited: "+k);
	return positions;
}
export const managedProofReceipts={dotnet: "1fe5818740b34a710144804bf2088b4716d0ceb59694d7c3343eeeb29b0cf8a7",jvm: "f68a1f616597165c6b2abff6ba928248d597dac0e4e13f6dcc152008dd414844"};
/**
 * Authenticate managed proof installations and assign their public positions.
 *
 * @param bytes - Read the named receipt from the retained evidence.
 * @param existing - Public positions already verified by other receipts.
 */
export async function installedManagedProof(bytes,existing)
{
	const ids=[],seen=new Set(existing);
	for(const [group,pin] of Object.entries(managedProofReceipts))
	{
		const raw=await bytes("managed-proof-"+group+".json");assert.equal(sha256(raw),pin);
		const r=JSON.parse(raw);assert.equal(r.group,group);const cells=managedProofPositions(group,r.releases,seen);assert.deepEqual(r.positions,cells);
		for(const k of cells)
		{seen.add(k);ids.push(k);}
	}
	return ids;
}

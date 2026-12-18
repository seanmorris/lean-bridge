/** @file Resolve and invoke each unchanged Java, Kotlin and C# specialization application in isolation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {checkManagedSignatureResults} from "./candidate-managed-specialization-clients.mjs";
import {signatureManagedSources} from "./candidate-managed-specialization-replay.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {withRepairedMavenInstaller,checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {compileResolvedMavenClient} from "./repaired-owned-maven-installs.mjs";
import {recursiveJvmRuntimeImage} from "./repaired-jvm-recursive-installs.mjs";
import {runNamedNullNuget} from "./successor-managed-null-nuget.mjs";

export const managedSpecializationParent="cd24ae2e7928a7640e6a221ec225007fa509c80b22d9e926c74cc42c14248126";
// The validated NuGet runtime has ICU; the smaller JVM base does not. No libraries are injected into the application.
const nugetRuntime="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Check installed managed specializations against their release metadata.
 *
 * @param facts - Expected package metadata and hashes.
 * @param runs - Completed application executions.
 */
export function checkManagedSpecializationInstalls(facts,runs)
{
	assert.deepEqual(facts.unavailable,[]);assert.deepEqual(Object.keys(runs).sort(),["dotnet","java","kotlin"]);
	for(const h of ["java","kotlin","dotnet"])
	{
		const jvm=h!=="dotnet",pkg=facts.packages[jvm?"maven":"nuget"],obs=facts.rows[h].observations;
		assert.deepEqual(obs.map(o=>o.id),["original","boundary"]);assert.equal(runs[h].length,2);
		const outputs=runs[h].map((r,i)=>{
			const source=facts.sources[(i?signatureManagedSources.boundary:signatureManagedSources.client)(h)],o=obs[i];assert.equal(o.source,source);
			const pair=jvm?[r.installed,r.relocated]:[r.first,r.relocated];assert.deepEqual(pair,[o.original,o.relocated]);
			if(jvm)assert.equal(r.image,recursiveJvmRuntimeImage);else assert.match(r.image,/^sha256:[a-f0-9]{64}$/u);
			if(jvm)
{
				assert.equal(r.source,source);checkRepairedMavenResolution("specialized",r.resolution,pkg.archive,pkg.pom);
				assert.deepEqual(r.resolution.closure,facts.rows[h].resolution.resolved);
}else
{
				const lib="lib/net8.0/LeanBridge.Specialized.dll";
				assert.deepEqual([r.archive,r.caller,r.api,r.files,r.receipt,r.runtime],[pkg.archive,source,pkg.api[lib],pkg.fileSet,pkg.manifest,pkg.runtime]);
				assert.match(r.resolved.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
				assert.deepEqual(r.resolved,{requested: {"Specialized.Api": "[1.0.0, 1.0.0]"},resolved: "Specialized.Api/1.0.0",archiveSha512: r.resolved.archiveSha512,compile: lib,runtime: lib,feed: "prepared-only"});
				assert.equal(r.sdk.version,"8.0.424");assert.equal(r.version,"8.0.30");
				for(const k of ["host","deployed"])assert.match(r[k],/^[0-9a-f]{64}$/u);
}
			return pair;
		});assert.equal(checkManagedSignatureResults(h,outputs),facts.rows[h].checks);
	}
}
/**
 * Install the managed specialization packages in clean consumers.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param facts - Expected package metadata and hashes.
 */
export async function reinstallManagedSpecializations(cwd,root,facts)
{
	const handoff=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,facts.receipt);assert.deepEqual(receipt.packages.flatMap(p=>p.artifacts),facts.archives);
	const expected={archiveSha256: facts.packages.maven.archive,pomSha256: facts.packages.maven.pom,resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
	const runs={};await withRepairedMavenInstaller(async install=>{
		for(const h of ["java","kotlin","dotnet"])
{
			const trials=[];for(const [i,o] of facts.rows[h].observations.entries())
{
				const file=(i?signatureManagedSources.boundary:signatureManagedSources.client)(h),code=await readFile(i?new URL("../../"+file,import.meta.url):join(cwd,file));
				assert.deepEqual([sha256(code),o.source],[facts.sources[file],facts.sources[file]]);
				if(h==="dotnet")
{
					const pkg=receipt.packages.find(p=>p.target==="nuget");assert.equal(pkg.name,"Specialized.Api");const [a]=pkg.artifacts;
					trials.push(await runNamedNullNuget({load: p=>import(pathToFileURL(join(cwd,p))),file: join(handoff,a.path),archive: a.sha256,caller: code,command: process.env.LEAN_BRIDGE_DOTNET,runtimeImage: process.env.LEAN_BRIDGE_SPECIALIZATION_NUGET_IMAGE??nugetRuntime},"specialization-"+o.id));
}else trials.push(await install("specialized",handoff,expected,v=>compileResolvedMavenClient(v,h,code,o.original)));
}runs[h]=trials;console.error(facts.route+" "+h+": original and boundary specialization callers installed and relocated");
}
	});checkManagedSpecializationInstalls(facts,runs);return runs;
}

/** @file Run the recursive public, cold rejection and acyclic control clients from a named NuGet restore. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {installFinContainerEdgeDotnet} from "../../tests/helpers/fin-container-edge-dotnet-closure.mjs";
import {namedNugetResolution} from "./successor-managed-null-nuget.mjs";
import {runIsolatedNugetDeployment} from "./isolated-nuget-deployment.mjs";

export const recursiveNugetImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Restore the recursive NuGet package in an independent application.
 *
 * @param file - Path to the published package.
 * @param report - Recorded installation results.
 * @param facts - Expected package metadata and hashes.
 * @param blob - Original archive or retained upload data.
 */
export async function installRecursiveNuget(file,report,facts,blob)
{
	const source=n=>blob("tests/fixtures/structured-callable-consumers/"+n).toString();
	const entry=source("dotnet-recursive-installed.cs"),values=source("dotnet-values.cs"),base=source("dotnet.cs");
	const acyclic=base.replace("internal static class Program","internal static class AcyclicCases")
		.replace("private static void Main()","internal static void Run()").replace("Expired or wrong-thread host callback","Invalid native copied input");
	assert.deepEqual([sha256(entry),sha256(values)],[facts.sites.public,facts.sites.values]);
	const command=await realpath(process.env.LEAN_BRIDGE_DOTNET),image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
	assert.equal(image,recursiveNugetImage);
	const scratch=await mkdtemp(join(tmpdir(),"lb-recursive-nuget-install-")),root=join(scratch,"consumer"),assembly="LeanBridge.Structured.dll",version="8.0.30";
	try
	{
		await mkdir(root);await writeFile(join(root,"consumer.cs"),entry,{flag: "wx"});
		const {context}=await installFinContainerEdgeDotnet({root,archive: file,archiveSha256: facts.archive,command,additionalSources: {"Acyclic.cs": acyclic,"StructuredValues.cs": values}});
		const sdk=JSON.parse(await readFile(join(root,"global.json"))).sdk.version;assert.equal(sdk,"8.0.424");
		const original=createHash("sha512").update(await readFile(file)).digest("base64");
		const resolved=namedNugetResolution(JSON.parse(await readFile(join(root,"obj/project.assets.json"))),root,original,"Lean.Structured",assembly);
		const inner=JSON.parse(context.receiptBytes);assert.deepEqual([sha256(context.receiptBytes),context.outputs[assembly].sha256],[facts.inner,facts.assembly]);
		const native=Object.fromEntries(Object.entries(context.outputs).filter(([p])=>p.endsWith(".so")).map(([p,v])=>[p,v.sha256]));
		assert.deepEqual(native,facts.libraries);assert.deepEqual(context.outputs[assembly],inner.files["lib/net8.0/"+assembly]);
		const modes=["public","cold","acyclic"],{checks,calls,rejected,shapes}=report.acyclic;assert.equal(checks,274237);
		assert.ok(report.tamperChecks.every(t=>t.cold.checks===5));
		const expected=[{mode: "public",checks: 15},{mode: "cold",checks: 5},{checks,calls,rejected,shapes}].map(o=>JSON.stringify(o)+"\n").join("");
		const runs=await runIsolatedNugetDeployment({scratch,root,context,version,image,expected,modes});
		const observations=Object.fromEntries(Object.entries(runs).map(([phase,text])=>[phase,text.trimEnd().split("\n").map(s=>JSON.parse(s))]));
		return {
			image
			, sdk
			, version
			, archive: facts.archive
			, runtime: inner.runtimeIdentity
			, api: facts.assembly
			, native
			, resolved
			, callers: {public: sha256(entry),values: sha256(values),acyclic: sha256(acyclic),originalAcyclic: sha256(base)}
			, observations};
	}finally
	{await rm(scratch,{recursive: true});}
}

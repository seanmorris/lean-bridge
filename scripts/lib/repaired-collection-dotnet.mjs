/** @file Reinstall the NuGet collections archive by name and run its original application twice without source or SDK. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installFinContainerEdgeDotnet} from "../../tests/helpers/fin-container-edge-dotnet-closure.mjs";
import {namedNugetResolution} from "./successor-managed-null-nuget.mjs";
import {runIsolatedNugetDeployment} from "./isolated-nuget-deployment.mjs";

const name="Lean.Collections",assembly="LeanBridge.Collections.dll";
/**
 * Restore from an empty cache, then transfer only the checked deployment and .NET shared framework to an offline host.
 *
 * @param row - Authenticated collection route and expected public observations.
 * @param file - Authenticated original nupkg.
 * @param caller - Original C# program, not a generated replay of the expected results.
 * @param [keepDeployment] - Retain every file hash for comparing independent client builds.
 */
export async function reinstallCollectionDotnet(row,file,caller,keepDeployment=false)
{
	const image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;assert.match(image,/^sha256:[0-9a-f]{64}$/u);
	const command=await realpath(process.env.LEAN_BRIDGE_DOTNET),scratch=await mkdtemp(join(tmpdir(),"lb-collections-nuget-")),root=join(scratch,"consumer");
	try
	{
		const [calls]=row.calls;assert.equal(sha256(caller),calls.source);
		const bytes=await readFile(file);assert.equal(sha256(bytes),row.archive.sha256);assert.equal(bytes.length,row.archive.bytes);
		const hash=createHash("sha512").update(bytes).digest("base64");
		await mkdir(root);await writeFile(join(root,"consumer.cs"),caller,{flag: "wx"});
		const {context}=await installFinContainerEdgeDotnet({root,command,archive: file,archiveSha256: row.archive.sha256});
		const sdk=JSON.parse(await readFile(join(root,"global.json"))).sdk.version;assert.equal(sdk,"8.0.424");
		const resolved=namedNugetResolution(JSON.parse(await readFile(join(root,"obj/project.assets.json"))),root,hash,name,assembly);
		assert.equal(sha256(context.receiptBytes),row.inner);const receipt=JSON.parse(context.receiptBytes),api=receipt.files["lib/net8.0/"+assembly];
		assert.equal(receipt.runtimeIdentity,row.runtime);assert.deepEqual(context.outputs[assembly],api);
		const native=Object.fromEntries(Object.entries(receipt.files).filter(([p])=>p.startsWith("runtimes/linux-x64/native/")));assert.equal(Object.keys(native).length,4);
		for(const [p,v] of Object.entries(native))assert.deepEqual(context.outputs[p],v);
		const version=calls.version,expected=["collections-dotnet-ok",calls.checks,calls.calls,calls.rejected].join(":");
		await runIsolatedNugetDeployment({scratch,root,context,version,image,expected: expected+"\n"});
		return {archive: row.archive.sha256,resolved,sdk,version,image,caller: calls.source,host: context.interpreter.sha256,inner: row.inner,api: api.sha256,native,deployed: sha256(canonicalJson(context.outputs)),...keepDeployment?{deployment: context.outputs}:{},installed: expected,relocated: expected};
	}
	finally
	{await rm(scratch,{recursive: true});}
}

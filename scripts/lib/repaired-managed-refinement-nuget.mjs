/** @file Reinstall the original bounded-number or positive-number callback client using the component's public NuGet ID. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {managedRefinements} from "./candidate-managed-callback-fin.mjs";
import {runNamedNullNuget} from "./successor-managed-null-nuget.mjs";

/**
 * Identify the caller and package from the authenticated handoff and original program. Compare
 * the built, moved and source-free .NET program to the generated assembly in that same archive.
 *
 * @param options - Original checkout, handoff directory, suite and previously verified build identities.
 * @param options.cwd - Immutable product checkout used to authenticate the original caller.
 * @param options.root - Extracted package-set root.
 * @param options.kind - Fin or Subtype.
 * @param options.record - Independently checked route receipt and package digests.
 * @param options.program - Digest of the original C# source.
 * @param options.command - Absolute path to the selected .NET host.
 */
export async function reinstallManagedRefinementNuget({cwd,root,kind,record,program,command})
{
	assert.ok(Object.hasOwn(managedRefinements,kind));const {assembly,checks}=managedRefinements[kind];
	const load=p=>import(pathToFileURL(join(cwd,p))),caller=await readFile(join(cwd,"tests/fixtures/callback-"+kind+"-consumers/dotnet.cs"));
	assert.equal(sha256(caller),program);
	const {receipt,result}=await (await load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,record.receipt);const pkg=receipt.packages.find(p=>p.target==="nuget"),facts=record.packs.nuget,[a]=facts.artifacts;
	assert.deepEqual([pkg.name,pkg.version,pkg.runtimeIdentity,pkg.artifacts],[assembly,"1.0.0",record.runtime,[a]]);
	assert.equal(a.path,"archives/"+assembly+".1.0.0.nupkg");
	const trace=await runNamedNullNuget({load,file: join(root,a.path),archive: a.sha256,caller,command},kind);
	assert.deepEqual([trace.archive,trace.api,trace.files,trace.receipt,trace.caller],[a.sha256,facts.api,facts.fileSet,facts.manifest,program]);
	assert.deepEqual([trace.first,trace.relocated],Array(2).fill("callback-"+kind+"-remaining-ok:"+checks+"\n"));
	return trace;
}

/** @file Inspect the delivered CLR image without loading it or restoring any consumer packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const project=fileURLToPath(new URL("../fixtures/candidate-managed-owned/RecordSurface.csproj",import.meta.url));
const assembly="lib/net8.0/LeanBridge.OwnedCheckedRecords.dll";
const record=(fields)=>({properties: [...fields].sort(),fields: [],constructors: [fields]});

/**
 * Match the public properties, constructor arguments and callable methods in the installed DLL.
 *
 * @param rows - Output from the metadata reader, in the same order as the four handoffs.
 */
export function checkOwnedNugetSurfaces(rows)
{
	assert.equal(rows.length,4);
	for(const [i,row] of rows.entries())
	{
		const full=i%2===0, methods=["ClaimFor","NewTicket","Serial"];
		if(full) methods.push("EchoClaim","EchoGrant","WithClaimCallback");
		assert.match(row.assembly,/^[0-9a-f]{64}$/u);
		assert.deepEqual(row,{
			member: assembly
			, assembly: row.assembly
			, claim: record(["Holder","Quota"])
			, grant: full?record(["Holder","Weight","Limit"]):null
			, methods: methods.sort()});
	}
	assert.notEqual(rows[0].assembly,rows[1].assembly);
	return rows;
}

/**
 * Inspect all four NuGet packages in one invocation of an offline, single-core .NET reader.
 *
 * @param archives - Absolute paths to the already authenticated packages for the four routes.
 */
export async function readOwnedNugetSurfaces(archives)
{
	assert.equal(archives.length,4);
	return checkOwnedNugetSurfaces(await readPackageMetadata(project,"RecordSurface",archives));
}
/**
 * Run an offline verifier-owned metadata reader; do not load packaged code into the CLR.
 *
 * @param reader - Archive reader for the selected entry.
 * @param entry - Package entry to inspect.
 * @param archives - Release archives indexed by name.
 */
export async function readPackageMetadata(reader,entry,archives)
{
	const root=await mkdtemp(join(tmpdir(),"managed-assembly-reader-"));
	try
	{
		const feed=join(root,"empty-feed"),output=join(root,"out");await mkdir(feed);
		const dotnet=process.env.LEAN_BRIDGE_DOTNET || "dotnet";
		const env={
			...process.env
			, DOTNET_CLI_HOME: root
			, DOTNET_NOLOGO: "1"
			, DOTNET_PROCESSOR_COUNT: "1"
			, DOTNET_CLI_TELEMETRY_OPTOUT: "1"
			, DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: "1"
			, MSBUILDDISABLENODEREUSE: "1"
			, NUGET_PACKAGES: join(root,"packages")};
		const run=(args)=>execFileSync(dotnet,args,{cwd: root,env,encoding: "utf8",maxBuffer: 2<<20});
		run([
			"build",reader,"--source",feed
			, "--artifacts-path",join(root,"artifacts"),"--output",output
			, "--disable-build-servers","-p:UseSharedCompilation=false"
			, "-p:NuGetAudit=false","-m:1","--verbosity","quiet"]);
		return JSON.parse(run([join(output,entry+".dll"),...archives]));
	}
	finally
	{await rm(root,{recursive: true,force: true});}
}

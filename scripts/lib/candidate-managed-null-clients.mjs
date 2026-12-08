/** @file Separately re-install the exact managed archive without Lean, on a fresh consumer host. */
import assert from "node:assert/strict";
import {mkdir,rename,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
/**
 * Run each downstream compiler and application, then move and execute the same installed bits.
 *
 * @param opts - Original archive, explicit host profile and pinned candidate sources.
 * @param opts.cwd - Candidate checkout supplying immutable consumer harnesses.
 * @param opts.scratch - Private workspace.
 * @param opts.file - Authenticated JAR or NuGet package.
 * @param opts.archive - Archive digest.
 * @param opts.group - Jvm or dotnet.
 * @param opts.profiles - Selected consumer profiles.
 * @param opts.source - Reads the candidate caller without materializing any author project.
 */
export async function reinstallManagedNull({cwd,scratch,file,archive,group,profiles,source})
{
	const load=p=>import(pathToFileURL(join(cwd,"tests/helpers",p)).href);
	const jvm=group==="jvm",{nativeFixtureEnvironment}=await load("copied-fixture-install.mjs"),env=nativeFixtureEnvironment(profiles);
	const {installFinContainerEdgeJvm,runFinContainerEdgeJvm,verifyFinContainerEdgeJvmEnvironment}=await load("fin-container-edge-jvm-closure.mjs");
	const {installFinContainerEdgeDotnet,runFinContainerEdgeDotnet,verifyFinContainerEdgeDotnetEnvironment}=await load("fin-container-edge-dotnet-closure.mjs");
	const results={};
	for(const profile of profiles)
	{
		const root=join(scratch,profile),moved=join(scratch,profile+"-relocated"),extension={java: "java",kotlin: "kt",dotnet: "cs"}[profile];await mkdir(root);
		try
		{
			await writeFile(join(root,"consumer."+extension),source(profile),{flag: "wx"});
			const options={profile,root,archive: file,archiveSha256: archive,environment: env,command: env.LEAN_BRIDGE_DOTNET};
			const {context,run}=await (jvm?installFinContainerEdgeJvm:installFinContainerEdgeDotnet)(options),first=await run();
			await rename(root,moved);const relocated={...context,root: moved};
			const closure=await (jvm?verifyFinContainerEdgeJvmEnvironment:verifyFinContainerEdgeDotnetEnvironment)(relocated);
			const again=await (jvm?runFinContainerEdgeJvm:runFinContainerEdgeDotnet)(relocated);
			for(const r of [first,again]) assert.deepEqual([r.stdout,r.stderr],["host-null-"+profile+":22\n",""]);
			results[profile]={first: first.stdout,relocated: again.stdout,archive,...closure};
		}
		finally
		{await rm(root,{recursive: true,force: true});await rm(moved,{recursive: true,force: true});}
	}
	return results;
}

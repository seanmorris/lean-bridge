/** @file Restore a single public JVM caller from an authenticated Maven handoff. */
import {cp,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {copiedCleanEnvironment} from "../../tests/helpers/copied-fixture-install.mjs";
import {installedJvmCorpus} from "../../tests/helpers/type-corpus-jvm.mjs";
import {provideLockedMavenDependencies} from "./candidate-jvm-maven-prerequisites.mjs";

/**
 * Install only the release files, remove them before execution, and run twice.
 *
 * @param dir - Single authenticated build directory.
 * @param original - Verified per-route, per-language report.
 * @param fixture - Local caller, signatures and compiler rejection cases.
 */
export async function replayJvmClient(dir,original,fixture)
{
	const {path,profile,packages: [pkg]}=original;
	const consumer=await mkdtemp(join(tmpdir(),"stock-maven-"));
	try
	{
		const handoff=join(consumer,"release");
		await cp(join(dir,path,"handoff","archives"),join(handoff,"archives"),{recursive: true});
		const dependencies=await provideLockedMavenDependencies({handoff,pkg});
		return await installedJvmCorpus({
			library: {jvmModule: pkg.name.replace(":",".")}
			, profile,consumer,handoff,pkg,dependencies
			, environment: process.env,clean: copiedCleanEnvironment
			, fixture: {...fixture,removeHandoffBeforeExecution: true}
		});
	}
	finally
	{await rm(consumer,{recursive: true,force: true});}
}

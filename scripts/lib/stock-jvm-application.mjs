/** @file Observe an installed JVM application after all shutdown hooks finish. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {promisify} from "node:util";

const execute=promisify(execFile);

/**
 * Keep the application's own stderr separate from build-tool diagnostics.
 *
 * @param java - Runtime executable, not the Maven or compiler launcher.
 * @param args - JVM and application arguments.
 * @param cwd - Isolated consumer directory.
 * @param env - Consumer environment without producer tools.
 * @param maxBuffer - Per-stream byte limit.
 */
export async function runInstalledJvm(java,args,cwd,env,maxBuffer=4<<20)
{
	const {stdout,stderr}=await execute(java,args,{cwd,env,timeout: 180000,maxBuffer});
	assert.equal(stderr,"","Unexpected JVM diagnostic: "+stderr);
	return stdout.trim();
}

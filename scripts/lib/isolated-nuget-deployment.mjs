/** @file Launch only the restored application and the stock .NET framework in an offline, source-free host. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {open,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";

const runApplication=`tar -xf -
test -z "$(./dotnet --list-sdks)"
export DOTNET_ROOT="$PWD"
export DOTNET_MULTILEVEL_LOOKUP=0
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1
./dotnet --list-runtimes
run_app() {
  sha256sum --check --status ../app.sha256
  if [ "$#" -eq 0 ]; then ../dotnet Consumer.dll; else for mode do ../dotnet Consumer.dll "$mode"; done; fi
  sha256sum --check --status ../app.sha256
}
(cd installed && run_app "$@")
mv installed relocated
(cd relocated && run_app "$@")`;
/**
 * Recheck every deployed file before and after both executions, including after moving the application.
 *
 * @param options - Isolated restore scratch, selected host, deployment and original expected stdout.
 * @param options.scratch - Temporary staging area for the deployment and framework.
 * @param options.root - Task-owned project and feed removed before the first execution.
 * @param options.context - Verified output file identities and selected host.
 * @param options.version - Exact framework and hostfxr version.
 * @param options.image - Immutable local runtime image ID.
 * @param options.expected - Complete expected application output, including its newline.
 * @param options.modes - Optional list of individual public client invocations, each in a fresh process.
 */
export async function runIsolatedNugetDeployment({scratch,root,context,version,image,expected,modes=[]})
{
	assert.equal(version,"8.0.30");assert.match(image,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(Array.isArray(modes)&&modes.every(m=>/^[a-z]+$/u.test(m)));
	assert.ok(expected.endsWith("\n"));await rename(join(root,"out"),join(scratch,"installed"));await rm(root,{recursive: true});
	await writeFile(join(scratch,"app.sha256"),Object.entries(context.outputs).map(([p,v])=>v.sha256+"  "+p+"\n").join(""),{flag: "wx"});
	const tar=join(scratch,"deployment.tar");execFileSync("tar",["-cf",tar,"-C",scratch,"installed","app.sha256","-C",dirname(context.command),"dotnet","host/fxr/"+version,"shared/Microsoft.NETCore.App/"+version]);
	const fd=await open(tar,"r");
	try
	{
		const affinity=process.env.LEAN_BRIDGE_REPLAY_CPU;
		if(affinity!==undefined)assert.match(affinity,/^\d+$/u);
		const output=runCleanStockApplication("docker",["run","--rm","--pull=never","--network=none","--read-only","--cpus=1","--cpu-shares=64",...affinity?["--cpuset-cpus="+affinity]:[],"--memory=1536m","--tmpfs","/tmp:rw,exec,size=768m","--workdir","/tmp","-i","--entrypoint","/bin/sh",image,"-ec",runApplication,"nuget-consumer",...modes],{encoding: "utf8",timeout: 240000,maxBuffer: 1<<20,stdio: [fd.fd,"pipe","pipe"]});
		const framework="Microsoft.NETCore.App "+version+" [/tmp/shared/Microsoft.NETCore.App]\n";
		assert.equal(output,framework+expected+expected);
		const calls=output.slice(framework.length);return {first: calls.slice(0,expected.length),relocated: calls.slice(expected.length)};
	}
	finally
	{await fd.close();}
}

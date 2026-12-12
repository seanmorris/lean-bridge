/** @file Launch only the restored application and the stock .NET framework in an offline, source-free host. */
import assert from "node:assert/strict";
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
(cd installed && sha256sum --check --status ../app.sha256 && ../dotnet Consumer.dll && sha256sum --check --status ../app.sha256)
mv installed relocated
(cd relocated && sha256sum --check --status ../app.sha256 && ../dotnet Consumer.dll && sha256sum --check --status ../app.sha256)`;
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
 */
export async function runIsolatedNugetDeployment({scratch,root,context,version,image,expected})
{
	assert.equal(version,"8.0.30");assert.match(image,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(expected.endsWith("\n"));await rename(join(root,"out"),join(scratch,"installed"));await rm(root,{recursive: true});
	await writeFile(join(scratch,"app.sha256"),Object.entries(context.outputs).map(([p,v])=>v.sha256+"  "+p+"\n").join(""),{flag: "wx"});
	const tar=join(scratch,"deployment.tar");execFileSync("tar",["-cf",tar,"-C",scratch,"installed","app.sha256","-C",dirname(context.command),"dotnet","host/fxr/"+version,"shared/Microsoft.NETCore.App/"+version]);
	const fd=await open(tar,"r");
	try
	{
		const affinity=process.env.LEAN_BRIDGE_REPLAY_CPU;
		if(affinity!==undefined)assert.match(affinity,/^\d+$/u);
		const output=execFileSync("docker",["run","--rm","--pull=never","--network=none","--read-only","--cpus=1","--cpu-shares=64",...affinity?["--cpuset-cpus="+affinity]:[],"--memory=1536m","--tmpfs","/tmp:rw,exec,size=768m","--workdir","/tmp","-i","--entrypoint","/bin/sh",image,"-ec",runApplication],{encoding: "utf8",timeout: 240000,maxBuffer: 1<<20,stdio: [fd.fd,"pipe","pipe"]});
		const framework="Microsoft.NETCore.App "+version+" [/tmp/shared/Microsoft.NETCore.App]\n";
		assert.equal(output,framework+expected+expected);
		const [first,relocated]=output.slice(framework.length).trimEnd().split("\n");return {first: first+"\n",relocated: relocated+"\n"};
	}
	finally
	{await fd.close();}
}

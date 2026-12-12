/** @file Reinstall the NuGet collections archive by name and run its original application twice without source or SDK. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,open,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installFinContainerEdgeDotnet} from "../../tests/helpers/fin-container-edge-dotnet-closure.mjs";
import {namedNugetResolution} from "./successor-managed-null-nuget.mjs";

const name="Lean.Collections",assembly="LeanBridge.Collections.dll";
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
 * Restore from an empty cache, then transfer only the checked deployment and .NET shared framework to an offline host.
 *
 * @param row - Authenticated collection route and expected public observations.
 * @param file - Authenticated original nupkg.
 * @param caller - Original C# program, not a generated replay of the expected results.
 */
export async function reinstallCollectionDotnet(row,file,caller)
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
		await rename(join(root,"out"),join(scratch,"installed"));await rm(root,{recursive: true});
		await writeFile(join(scratch,"app.sha256"),Object.entries(context.outputs).map(([p,v])=>v.sha256+"  "+p+"\n").join(""),{flag: "wx"});
		const version=calls.version;assert.equal(version,"8.0.30");
		const tar=join(scratch,"deployment.tar");execFileSync("tar",["-cf",tar,"-C",scratch,"installed","app.sha256","-C",dirname(command),"dotnet","host/fxr/"+version,"shared/Microsoft.NETCore.App/"+version]);
		const fd=await open(tar,"r");let output;
		try
		{
			output=execFileSync("docker",["run","--rm","--pull=never","--network=none","--read-only","--cpus=1","--cpu-shares=64","--memory=1536m","--tmpfs","/tmp:rw,exec,size=768m","--workdir","/tmp","-i","--entrypoint","/bin/sh",image,"-ec",runApplication],{encoding: "utf8",timeout: 240000,maxBuffer: 1<<20,stdio: [fd.fd,"pipe","pipe"]});
		}
		finally
		{await fd.close();}
		const expected=["collections-dotnet-ok",calls.checks,calls.calls,calls.rejected].join(":");
		assert.equal(output,"Microsoft.NETCore.App "+version+" [/tmp/shared/Microsoft.NETCore.App]\n"+expected+"\n"+expected+"\n");
		return {archive: row.archive.sha256,resolved,sdk,version,image,caller: calls.source,host: context.interpreter.sha256,inner: row.inner,api: api.sha256,native,deployed: sha256(canonicalJson(context.outputs)),installed: expected,relocated: expected};
	}
	finally
	{await rm(scratch,{recursive: true});}
}

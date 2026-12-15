/** @file Check the package selected by stock NuGet and run its original client from the deployment alone. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {lstat,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {runIsolatedNugetDeployment} from "./isolated-nuget-deployment.mjs";

const clients={
	"host-null": ["HostNullDemo.Api","LeanBridge.HostNullDemo.dll","host-null-dotnet:22\n"]
	, "packet-aliases": ["Lean.Aliases","LeanBridge.Aliases.dll","alias-dotnet-ok:3876\n"]
	, "packet-variants": ["Lean.Variants","LeanBridge.Variants.dll","variant-dotnet-ok:209519\n"]
	, "envelope-original": ["Lean.Recursive","LeanBridge.Recursive.dll","recursive-dotnet-installed:685:256\n"]
	, "envelope-boundary": ["Lean.Recursive","LeanBridge.Recursive.dll","envelope/empty=0\nenvelope/nested=12\nenvelope/cycle=rejected\nenvelope/recovered=0\n"]
	, "direct-proof": ["DirectProofErasure.Api","LeanBridge.Directprooferasure.dll","direct-proof-dotnet:1005\n"]
	, "direct-fin-original": ["native-fin","LeanBridge.NativeFin.dll","dotnet-fin-ok:2022\n"]
	, "direct-fin-boundary": ["native-fin","LeanBridge.NativeFin.dll","direct-fin: 7 0 1180591620717411303423 slot:14\n"]
	, "dependent-original": ["DependentFin.Api","LeanBridge.Dependentfin.dll","dependent-fin-ok:2036\n"]
	, "dependent-boundary": ["DependentFin.Api","LeanBridge.Dependentfin.dll","0\narg2 is not below its dependent Fin bound arg1\nedge:"+String(2n**131n)+"\n"]
	, "defaults-original": ["OptionalParameters.Api","LeanBridge.Defaults.dll","optional-parameter-dotnet:21\n"]
	, "defaults-boundary": ["OptionalParameters.Api","LeanBridge.Defaults.dll","184467440737095516160\n"+String((1n<<160n)+1n)+"\n7\n"]
	, fin: ["LeanBridge.Reviewedcallbacks","LeanBridge.Reviewedcallbacks.dll","callback-fin-remaining-ok:19\n"]
	, "option-fin-valid": ["LeanBridge.Finreplies","LeanBridge.Finreplies.dll","option-fin-valid:8\n"]
	, "option-fin-bounds": ["LeanBridge.Finreplies","LeanBridge.Finreplies.dll","option-fin-bounds:6-refused:6-recovered:continuation-suppressed\n"]
	, subtype: ["LeanBridge.Callbacksubtypes","LeanBridge.Callbacksubtypes.dll","callback-subtype-remaining-ok:14\n"]
	, "direct-subtype-original": ["StructuralSubtypes.Api","LeanBridge.Structuralsubtypes.dll",JSON.stringify({checks: 4119,rejections: 1042,snapshotControls: 6})+"\n"]
	, "direct-subtype-boundary": ["StructuralSubtypes.Api","LeanBridge.Structuralsubtypes.dll",String((1n<<130n)+7n)+"\ncheckedPositive rejected zero\n1\n"]
	, "owned-full": ["LeanBridge.OwnedCheckedRecords","LeanBridge.OwnedCheckedRecords.dll","owned-checked-record-dotnet:190\n"]
	, "owned-result-only": ["LeanBridge.OwnedCheckedRecords.ResultOnly","LeanBridge.OwnedCheckedRecords.dll","owned-checked-record-result-only-dotnet:4\n"]
	, "specialization-original": ["Specialized.Api","LeanBridge.Specialized.dll","specialization-ok:2030\n"]
	, "specialization-boundary": ["Specialized.Api","LeanBridge.Specialized.dll",[0n,(1n<<130n)+7n].map(n=>[15,4,37,n,2n*n].join(",")+"\n").join("")]
};
const client=kind=>{assert.ok(Object.hasOwn(clients,kind),"unknown NuGet caller");return clients[kind];};
/**
 * Identify the single direct dependency in NuGet's actual restore graph. The .NET shared framework
 * is supplied by the host; the Lean runtime must already be inside the selected package.
 *
 * @param assets - NuGet-generated project.assets.json.
 * @param root - Clean isolated project used for this restore.
 * @param original - SHA-512 of the original .nupkg, in NuGet's base64 form.
 * @param kind - Which immutable public application is consuming the package.
 */
export function nullNugetResolution(assets,root,original,kind="host-null")
{
	const [name,assembly]=client(kind);return namedNugetResolution(assets,root,original,name,assembly);
}
/**
 * Read the actual NuGet dependency graph for one package with an embedded Lean runtime.
 *
 * @param assets - Generated project.assets.json.
 * @param root - Isolated consumer directory.
 * @param original - Base64 SHA-512 of the package in the prepared feed.
 * @param name - Public NuGet package requested by the client.
 * @param assembly - Expected .NET assembly filename.
 */
export function namedNugetResolution(assets,root,original,name,assembly)
{
	const id=name+"/1.0.0",lib="lib/net8.0/"+assembly;
	assert.match(original,/^[A-Za-z0-9+/]{86}==$/u);
	assert.equal(assets.version,3);assert.deepEqual(Object.keys(assets.packageFolders),[join(root,"packages")]);
	assert.deepEqual(Object.keys(assets.project.restore.sources),[join(root,"feed")]);
	const frameworks=assets.project.frameworks;assert.deepEqual(Object.keys(frameworks),["net8.0"]);const deps=frameworks["net8.0"].dependencies;
	assert.deepEqual(Object.keys(deps),[name]);assert.equal(deps[name].target,"Package");
	assert.ok(["[1.0.0]","[1.0.0, 1.0.0]"].includes(deps[name].version),deps[name].version);
	assert.deepEqual(Object.keys(assets.libraries),[id]);assert.deepEqual(Object.keys(assets.targets),["net8.0"]);
	const t=assets.targets["net8.0"];assert.deepEqual(Object.keys(t),[id]);
	const p=assets.libraries[id];assert.deepEqual([p.type,p.path,p.sha512],["package",id.toLowerCase(),original]);
	assert.deepEqual(t[id].dependencies??{},{});assert.deepEqual(Object.keys(t[id].compile),[lib]);assert.deepEqual(Object.keys(t[id].runtime),[lib]);
	return {requested: {[name]: deps[name].version},resolved: id,archiveSha512: original,compile: lib,runtime: lib,feed: "prepared-only"};
}
/**
 * Use only original product helpers for restore and closure checking. Remove the task-owned build,
 * feed and cache before launching the deployed program in isolation from the source tree.
 *
 * @param options - Exact package handoff, immutable caller, selected .NET host and product importer.
 * @param options.load - Import from the pinned product.
 * @param options.file - Original .nupkg path.
 * @param options.archive - Its authenticated SHA-256.
 * @param options.caller - Product's original application.
 * @param options.command - Trusted .NET 8 host.
 * @param kind - Fixed resolver and expected output of the original client.
 */
export async function runNamedNullNuget(options,kind="host-null")
{
	return runNugetInstall(options,kind);
}

/**
 * Hold the consumer project path constant for two fresh builds, then change only its directory.
 * Each isolated execution removes its own project, feed and cache before the next restore.
 *
 * @param options - Authenticated NuGet input and consumer toolchain.
 * @param kind - Immutable downstream client name.
 */
export async function auditNugetBuildPaths(options,kind="host-null")
{
	const parent=await mkdtemp(join(tmpdir(),"lb-path-control-"));
	try
	{
		const runs=[];
		for(const name of ["first","first","moved"])
		{
			const root=join(parent,name);
			runs.push(await runNugetInstall({...options,isolated: true,keepDeployment: true},kind,root));
			await assert.rejects(lstat(root),{code: "ENOENT"});
		}
		assert.deepEqual(runs[0],runs[1],"a fresh restore at the same path must reproduce the complete deployment");
		return runs;
	}
	finally
	{await rm(parent,{recursive: true,force: true});}
}

/**
 * Restore into a new project at the selected path and stage the isolated application separately.
 *
 * @param options - Verified archive, project inputs and runtime configuration.
 * @param kind - Client whose public name and output must match.
 * @param project - Optional private project path for the repeated-build control.
 */
async function runNugetInstall(options,kind,project)
{
	const {load,file,archive,caller,command,runtimeImage=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,isolated=false,keepDeployment=false}=options;
	const [name,assembly,expected]=client(kind),lib="lib/net8.0/"+assembly;
	const {installFinContainerEdgeDotnet}=await load("tests/helpers/fin-container-edge-dotnet-closure.mjs");
	const {runCopied,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
	const {nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	const scratch=await mkdtemp(join(tmpdir(),"lb-null-nuget-")),root=project??join(scratch,"consumer"),app=join(scratch,"deployed");
	try
	{
		const bytes=await readFile(file);assert.equal(sha256(bytes),archive);const original=createHash("sha512").update(bytes).digest("base64");
		await mkdir(root);await writeFile(join(root,"consumer.cs"),caller,{flag: "wx"});
		const owned=kind==="owned-full"||kind==="owned-result-only"
			?{receiptKind: "lean-bridge-owned-nuget-package",receiptSchemaVersion: kind==="owned-full"?2:1}:{};
		const {context,run}=await installFinContainerEdgeDotnet({root,archive: file,archiveSha256: archive,command,...owned});
		const assets=JSON.parse(await readFile(join(root,"obj/project.assets.json")));
		const resolved=nullNugetResolution(assets,root,original,kind),sdk=JSON.parse(await readFile(join(root,"global.json"))).sdk;
		const receipt=JSON.parse(context.receiptBytes),api=receipt.files[lib];assert.deepEqual(context.outputs[assembly],api);
		assert.deepEqual([receipt.name,receipt.version,receipt.assembly+".dll"],[name,"1.0.0",assembly]);
		if(isolated||kind.startsWith("owned-")||kind.startsWith("specialization-"))
		{
			const image=runtimeImage,version="8.0.30";
			assert.equal(sdk.version,"8.0.424");
			const native=Object.fromEntries(Object.entries(receipt.files).filter(([p])=>p.startsWith("runtimes/linux-x64/native/")));
			assert.ok(Object.keys(native).length>=4);for(const [p,identity] of Object.entries(native))assert.deepEqual(context.outputs[p],identity);
			const calls=await runIsolatedNugetDeployment({scratch,root,context,version,image,expected});
			return {resolved,archive,caller: sha256(caller),sdk,version,image,native,runtime: receipt.runtimeIdentity,host: context.interpreter.sha256,api: api.sha256,receipt: sha256(context.receiptBytes),files: context.packageFileSetSha256,deployed: sha256(canonicalJson(context.outputs)),...keepDeployment?{deployment: context.outputs}:{},...calls};
		}
		const check=result=>{assert.deepEqual([result.stdout,result.stderr],[expected,""]);return result.stdout;};
		const first=check(await run());await rename(join(root,"out"),app);await rm(root,{recursive: true});
		await assert.rejects(lstat(root),{code: "ENOENT"});
		const verify=async()=>{
			assert.deepEqual(await nativeArtifactPaths(app),Object.keys(context.outputs).sort());
			for(const [n,v] of Object.entries(context.outputs))assert.equal(sha256(await readFile(join(app,n))),v.sha256,n);
		};
		await verify();const relocated=check(await runCopied(context.command,["Consumer.dll"],app,{...copiedCleanEnvironment,DOTNET_ROOT: dirname(context.command),DOTNET_MULTILEVEL_LOOKUP: "0",DOTNET_CLI_TELEMETRY_OPTOUT: "1",DOTNET_NOLOGO: "1"}));await verify();
		return {resolved,archive,caller: sha256(caller),sdk,host: context.interpreter.sha256,api: api.sha256,receipt: sha256(context.receiptBytes),files: context.packageFileSetSha256,deployed: sha256(canonicalJson(context.outputs)),first,relocated};
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}

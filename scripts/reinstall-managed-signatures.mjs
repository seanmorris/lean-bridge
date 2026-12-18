/** @file Resolve one release's original Maven or NuGet signatures by package name and run both public clients. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {installFinContainerEdgeDotnet} from "../tests/helpers/fin-container-edge-dotnet-closure.mjs";
import {managedCompilationDiagnostic,managedDiagnosticCount,managedDiagnosticPattern} from "../tests/helpers/optional-parameter-installed-contract.mjs";
import {jvmRun} from "../tests/helpers/type-corpus-jvm-tools.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";
import {rejectedDefaultSites} from "./lib/candidate-managed-defaults.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {managedControlPins,managedSignaturePrograms,originalManagedControl} from "./lib/managed-signature-controls.mjs";
import {managedSignatureOrigin} from "./lib/installed-managed-signature-origin.mjs";
import {compileResolvedMavenClient} from "./lib/repaired-owned-maven-installs.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {signatureImage} from "./lib/repaired-signature-applications.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [suite,kind,group,stage,out,...extra]=process.argv.slice(2);
assert.ok(Object.hasOwn(managedControlPins,suite)&&["control","repaired"].includes(kind)&&["jvm","dotnet"].includes(group)&&stage&&out&&!extra.length);
const control=await originalManagedControl(suite),direct=suite==="direct-fin",defaults=suite==="defaults",repair=kind==="repaired";
const hash=o=>sha256(canonicalJson(o)),root=await realpath(stage),raw=await readFile(join(root,repair?"producer.json":"control.json")),r=JSON.parse(raw),product=repair?workshopPackageProduct:corpusCandidate;
assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.suite,r.product],[suite,product]);
const groups=direct?Object.fromEntries(Object.entries(control.routes).map(([k,v])=>[k,v.group])):control.groups;
assert.deepEqual(r.rows.map(row=>row.route),Object.keys(groups));
if(repair)
{
	const {hosted,comparison,...record}=r,origin=managedSignatureOrigin(suite,undefined,group);
	assert.deepEqual([hosted,comparison,hash(record)],[origin.hosted,origin.comparison,origin.comparison]);
}else assert.deepEqual([r.scope,r.certificate,r.run,r.job,r.attempt,r.log],["archived-managed-signature-control",managedControlPins[suite],control.hosted.run,control.hosted.job,1,control.log]);
const artifact=direct?"native-fin":defaults?"optionalparameters":"dependentfin",nupkg=direct?"native-fin":defaults?"OptionalParameters.Api":"DependentFin.Api";
/**
 * Check that the downstream compiler rejects an invalid signature.
 *
 * @param profile - Selected host and toolchain profile.
 * @param invalid - Caller source containing the expected invalid operations.
 * @param compile - Invoke the downstream compiler.
 */
async function reject(profile,invalid,compile)
{
	let rejected;
	await assert.rejects(compile,e=>{
		assert.equal(e.details?.exitCode,1);assert.ok(e.details.signal==null);const diag=managedCompilationDiagnostic(e),pattern=managedDiagnosticPattern(profile),count=managedDiagnosticCount(profile,diag);
		assert.ok(count>=2);const lines=rejectedDefaultSites(profile,invalid,diag,pattern);rejected={source: sha256(invalid),exit: 1,count,lines};return true;
	});return rejected;
}
const installs=[];
/**
 * Reinstall managed signature packages and run their original clients.
 *
 * @param install - Install the selected package and invoke the downstream checks.
 */
async function run(install)
{
	for(const row of r.rows)
	{
		const {route}=row,g=groups[route],old=direct?control.routes[route].originals[0]:control.records[route].first.trial;
		const handoff=join(root,route,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),release=repair?row.builds[0]:old.release;
		if(!repair)
		{
			const key=direct?route:"first-"+route.split("-")[0],u=control.hosted.uploads[key];assert.deepEqual([row.group,row.id,row.release],[hash(g),u.id??u.upload,old.release]);
		}
		assert.deepEqual([receipt.source.treeSha256,result.receiptSha256,Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]))],[release.tree??release.sourceTree,release.receipt,release.archives]);
		assert.deepEqual(receipt.packages.map(p=>[p.target,p.name,p.version,p.runtimeDelivery,p.role]),[["maven","org.leanbridge:"+artifact,"1.0.0","embedded","component"],["nuget",nupkg,"1.0.0","embedded","component"]]);
		const jvm=group==="jvm",pkg=receipt.packages[jvm?0:1],clients={};
		for(const profile of jvm?["java","kotlin"]:["dotnet"])
		{
			const obs=old.clients[profile],{caller,boundary,invalid}=await managedSignaturePrograms(suite,product,profile,obs),scratch=await mkdtemp(join(tmpdir(),"managed-bounds-client-"));
			try
			{
				if(jvm)
				{
					const [jar,pom]=pkg.artifacts,expected={archiveSha256: jar.sha256,pomSha256: pom.sha256,resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
					clients[profile]=await install(artifact,handoff,expected,async v=>{
						const results=[];for(const [i,code] of [caller,boundary].entries())results.push(await compileResolvedMavenClient(v,profile,code,obs.observations[i].original));
						if(!invalid)return {results};
						const java=profile==="java",n=java?"Consumer.java":"Consumer.kt",path=v.resolution.paths.map(p=>join(v.deploy,p)).join(":"),env={HOME: scratch,PATH: "/unavailable",LC_ALL: "C.UTF-8"};
						const home=java?null:dirname(dirname(await realpath(process.env.LEAN_BRIDGE_KOTLINC)));await writeFile(join(scratch,n),invalid,{flag: "wx"});
						const negative=await reject(profile,invalid,()=>java?jvmRun(v.tools.javac,["-J-XX:ActiveProcessorCount=1","-cp",path,n],scratch,env)
							:jvmRun(v.tools.java,["-XX:ActiveProcessorCount=1","-Xmx512m","-classpath",join(home,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",home,"-jdk-home",v.tools.jdk,"-classpath",path,n],scratch,env));
						return {results,negative};
					});
				}else
				{
					const [a]=pkg.artifacts,file=join(handoff,a.path),command=await realpath(process.env.LEAN_BRIDGE_DOTNET),results=[];
					for(const [i,code] of [caller,boundary].entries())
					{
						const trace=await runNamedNullNuget({load: p=>import(new URL("../"+p,import.meta.url)),file,archive: a.sha256,caller: code,command,runtimeImage: signatureImage,isolated: true},suite+"-"+(i?"boundary":"original"));
						assert.deepEqual([trace.first,trace.relocated],[obs.observations[i].original,obs.observations[i].relocated]);results.push(trace);
					}
					clients[profile]={results};
					if(invalid)
					{await writeFile(join(scratch,"consumer.cs"),invalid,{flag: "wx"});clients[profile].negative=await reject(profile,invalid,()=>installFinContainerEdgeDotnet({root: scratch,archive: file,archiveSha256: a.sha256,command}));}
				}
			}finally
			{await rm(scratch,{recursive: true,force: true});}
			console.log("Verified managed application",kind,suite,route,profile);
		}installs.push({route,receipt: result.receiptSha256,archives: pkg.artifacts,clients});
	}
}
if(group==="jvm")await withRepairedMavenInstaller(run);else await run(null);
const record={scope: "independent-managed-signature-install",product,suite,group,producer: sha256(raw),installs};
await writeFile(resolve(out),canonicalJson(record),{flag: "wx"});console.log("Verified",kind,suite,group,hash(record));

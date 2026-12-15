/** @file Resolve Maven and NuGet proof APIs by name. Recompile the forbidden calls as well as running the shipped positive programs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {managedProofCallers,managedProofNegatives,managedProofTest,managedProofTrees} from "./lib/managed-proof-acceptance.mjs";
import {directProofErasureManagedDiagnosticPattern} from "../tests/helpers/direct-proof-erasure-managed-report.mjs";
import {installFinContainerEdgeDotnet} from "../tests/helpers/fin-container-edge-dotnet-closure.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {compileResolvedMavenClient} from "./lib/repaired-owned-maven-installs.mjs";
import {jvmRun} from "../tests/helpers/type-corpus-jvm-tools.mjs";
import {signatureImage} from "./lib/repaired-signature-applications.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [stage,dest,...extra]=process.argv.slice(2);assert.ok(stage&&dest&&!extra.length);const root=await realpath(stage),raw=await readFile(join(root,"producer.json")),cert=JSON.parse(raw);
assert.equal(raw.toString(),canonicalJson(cert));const {hosted,comparison,...record}=cert,{product,group}=record,repair=product===workshopPackageProduct,jvm=group==="jvm";
assert.ok((repair||product===successorNpmProduct)&&(jvm||group==="dotnet"));assert.equal(sha256(canonicalJson(record)),comparison);
assert.deepEqual([record.verifier,record.test,hosted.run,hosted.job,hosted.attempt],["3fdb4c840ce41227e7b4f0168beeb17b2eaa0ab5",managedProofTest,49060995977,repair?150912294689:150912294933,1]);
// Authenticate the compact comparison before running any code from its packages.
const a=JSON.parse(corpusApi("artifacts/"+hosted.upload)),log=corpusApi("jobs/"+hosted.job+"/logs");
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
assert.deepEqual([a.name,a.workflow_run.id,a.digest,a.size_in_bytes,sha256(log)],["managed-proof-"+group+"-"+product+"-"+record.verifier,hosted.run,hosted.digest,hosted.bytes,hosted.log]);
checkUploadEvent(events,a);assert.deepEqual(events.filter(e=>e.startsWith("Managed proof "+group+" paired ")),["Managed proof "+group+" paired "+comparison]);
const source=p=>execFileSync("git",["show",product+":"+p]),test=source("tests/direct-proof-erasure-managed-installed.test.mjs");assert.equal(sha256(test),managedProofTest);
const negatives=managedProofNegatives(test);
/**
 * Verify that the downstream compiler rejects the forbidden proof caller.
 *
 * @param profile - Downstream consumer profile.
 * @param compile - Compile the forbidden application against the installed package.
 * @param scratch - Temporary workspace for the replay.
 */
async function rejected(profile,compile,scratch)
{
	try
	{await compile();}catch(e)
	{
		assert.equal(e.details?.exitCode,1,e.message);assert.ok(e.details.signal==null);
		const output=[e.details.stdout,e.details.stderr].filter(Boolean).join("\n");assert.match(output,directProofErasureManagedDiagnosticPattern(profile));
		const matched=output.match(directProofErasureManagedDiagnosticPattern(profile))[0].replaceAll(scratch,"<consumer>");
		return {exit: 1,diagnostic: matched,source: sha256(negatives[profile])};
	}
	assert.fail(profile+" unexpectedly accepted an erased proof argument");
}
const installs=[];
/**
 * Reinstall the managed proof packages and exercise the public clients.
 *
 * @param install - Install the package and invoke the downstream checks.
 */
async function run(install)
{
	for(const [i,route] of ["ordinary","reviewed"].entries())
	{
		const s=record.rows[i],dir=join(root,route),handoff=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		assert.deepEqual([s.group,s.route,receipt.source.treeSha256,s.builds.length],[group,route,managedProofTrees[group][route],2]);
		const rp=await readFile(join(dir,"report.json"));assert.equal(sha256(rp),s.report);assert.deepEqual(JSON.parse(rp).receipt,receipt);
		assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery],[jvm?"org.leanbridge:directprooferasure":"DirectProofErasure.Api","1.0.0","component","embedded"]);
		for(const b of s.builds)
		{assert.equal(result.receiptSha256,b.receipt);assert.deepEqual(b.archives,pkg.artifacts);}
		const clients={};for(const profile of jvm?["java","kotlin"]:["dotnet"])
		{
			const [ext,pin]=managedProofCallers[profile],caller=await readFile(join(dir,profile,"consumer."+ext));assert.equal(sha256(caller),pin);
			assert.deepEqual(caller,source("tests/fixtures/direct-proof-erasure-consumers/"+profile+"."+ext));assert.deepEqual(await readFile(join(dir,profile,"proof-argument-negative."+ext)),negatives[profile]);
			const scratch=await mkdtemp(join(tmpdir(),"managed-proof-negative-"));
			try
			{
				if(jvm)
				{
					const [jar,pom]=pkg.artifacts,expected={archiveSha256: jar.sha256,pomSha256: pom.sha256,resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
					clients[profile]=await install("directprooferasure",handoff,expected,async v=>{
						const java=profile==="java",n=java?"Consumer.java":"Consumer.kt",path=v.resolution.paths.map(p=>join(v.deploy,p)).join(":");
						await writeFile(join(scratch,n),negatives[profile]);const clean={HOME: scratch,PATH: "/no-author-tools",LC_ALL: "C.UTF-8"},kHome=java?null:dirname(dirname(await realpath(process.env.LEAN_BRIDGE_KOTLINC)));
						const negative=await rejected(profile,()=>java?jvmRun(v.tools.javac,["-J-XX:ActiveProcessorCount=1","-cp",path,n],scratch,clean)
							:jvmRun(v.tools.java,["-XX:ActiveProcessorCount=1","-Xmx512m","-classpath",join(kHome,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",kHome,"-jdk-home",v.tools.jdk,"-classpath",path,n],scratch,clean),scratch);
						return {...await compileResolvedMavenClient(v,profile,caller,"direct-proof-"+profile+":1005\n"),negative};
					});
				}else
				{
					const [a]=pkg.artifacts,file=join(handoff,a.path),command=await realpath(process.env.LEAN_BRIDGE_DOTNET);
					await writeFile(join(scratch,"consumer.cs"),negatives[profile]);
					const negative=await rejected(profile,()=>installFinContainerEdgeDotnet({root: scratch,archive: file,archiveSha256: a.sha256,command}),scratch);
					const trace=await runNamedNullNuget({load: p=>import(new URL("../"+p,import.meta.url)),file,archive: a.sha256,caller,command,runtimeImage: signatureImage,isolated: true},"direct-proof");
					clients[profile]={...trace,negative};
				}
			}finally
			{await rm(scratch,{recursive: true,force: true});}
			console.log("Verified stock proof client",product,profile,route);
		}
		installs.push({route,receipt: result.receiptSha256,archives: pkg.artifacts,clients});
	}
}
if(jvm)await withRepairedMavenInstaller(run);else await run(null);
const data=canonicalJson({scope: "installed-proof-free-managed-signature",group,product,producer: sha256(raw),hosted,installs});await writeFile(resolve(dest),data,{flag: "wx"});console.log(group,"completed",sha256(data));

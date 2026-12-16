/** @file Replay authenticated Ticket field and exchange clients in offline runtime-only deployments. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {runCopied} from "../tests/helpers/copied-fixture-install.mjs";
import {installFinContainerEdgeDotnet} from "../tests/helpers/fin-container-edge-dotnet-closure.mjs";
import {installMavenTasks} from "../tests/helpers/jvm-maven-installed.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {runIsolatedNugetDeployment} from "./lib/isolated-nuget-deployment.mjs";
import {ticketMavenResolution,ticketNugetResolution} from "./lib/managed-ticket-resolution.mjs";
import {recursiveJvmRuntimeImage,runRelocatedJvm} from "./lib/repaired-jvm-recursive-installs.mjs";
import {recursiveNugetImage} from "./lib/repaired-nuget-recursive-install.mjs";
import {ticketFieldInputs,ticketLeaseOutput} from "./lib/stock-ticket-field-audit.mjs";

const [mode,route,out,saved,...extra]=process.argv.slice(2);
assert.ok(["historical","repaired"].includes(mode)&&["ordinary","reviewed"].includes(route)&&out&&!extra.length,
	"Expected historical|repaired ordinary|reviewed REPORT_DIRECTORY [ORIGINAL_ZIP]");
const data=await ticketFieldInputs(),parent=data[mode],packed=parent.packed[route];
const row=group=>(mode==="historical"?data.controls[route][group]:parent.fields.reports[group]).rows[route];
const read=name=>readFile(new URL(name,import.meta.url),"utf8");
const field=ext=>read("./fixtures/candidate-managed-fields/Fields."+ext);
const application=await read("../tests/fixtures/structured-types/tariff-application.cs");
const observer=await read("../tests/fixtures/structured-types/tariff-incoming-observer.cs");
const caller=parent.callers.dotnet.facts[route].dotnet;
assert.deepEqual([sha256(application),sha256(observer)],[caller.program,caller.hostFacts.observer]);
const programs={dotnet: await field("cs"),java: await field("java"),kotlin: await field("kt"),exchange: "#define DIRECT_TICKETS\n"+application+"\n"+observer};
assert.equal(sha256(programs.exchange),caller.hostFacts.client);
for(const group of ["dotnet","jvm"])for(const [host,facts] of Object.entries(row(group).facts))
	assert.equal(sha256(programs[host]),facts.program,host);
const binaries={};
const env={...process.env};
for(const key of ["GITHUB_TOKEN","GH_TOKEN"])delete env[key];

/**
 * Restore each .NET caller separately and verify its entire output after moving it.
 *
 * @param handoff - Authenticated expanded archive.
 */
async function nuget(handoff)
{
	const pack=packed.packages.nuget,hosts={},image=recursiveNugetImage;
	const {resolution,facts}=row("dotnet");
	for(const host of ["dotnet","exchange"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"ticket-clr-")),root=join(scratch,"consumer");
		try
		{
			await mkdir(root);
			await writeFile(join(root,"consumer.cs"),programs[host],{flag: "wx"});
			const {context}=await installFinContainerEdgeDotnet({
				root,archive: join(handoff,pack.artifacts[0].path)
				, archiveSha256: pack.archive,command: env.LEAN_BRIDGE_DOTNET
				, receiptKind: "lean-bridge-owned-nuget-package",receiptSchemaVersion: 1
			});
			assert.equal(JSON.parse(await readFile(join(root,"global.json"))).sdk.version,"8.0.424");
			const assembly="LeanBridge.TariffQuotes.dll";
			assert.equal(sha256(context.receiptBytes),pack.manifest);
			assert.equal(context.outputs[assembly].sha256,pack.api["lib/net8.0/"+assembly]);
			assert.deepEqual(await ticketNugetResolution(root,pack),resolution);
			binaries[host]=context.outputs["Consumer.dll"].sha256;
			const expected=host==="dotnet"?facts.dotnet.runs[0]:ticketLeaseOutput(caller.observations);
			const {first,relocated}=await runIsolatedNugetDeployment({scratch,root,context,version: "8.0.30",image,expected});
			hosts[host]={program: sha256(programs[host]),runs: [first,relocated]};
			console.log(mode,route,host,"installed and relocated");
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	return {archive: pack.archive,resolution,hosts,image};
}

/**
 * Install by coordinate, compile both field callers and ship only the resolved JARs and java.base.
 *
 * @param handoff - Authenticated expanded archive.
 * @param pkg - Verified Maven package entry.
 */
async function maven(handoff,pkg)
{
	const root=await mkdtemp(join(tmpdir(),"ticket-jvm-")),project=join(root,"consumer");
	const release=join(root,"release"),installed=join(release,"installed");
	const jdk=env.JAVA_HOME,kotlin=env.LEAN_BRIDGE_KOTLIN_HOME,pack=packed.packages.maven;
	try
	{
		await copyFile(new URL("../tests/fixtures/jvm-sync-io/settings.xml",import.meta.url),join(root,"settings.xml"));
		const paths=[".jar",".pom"].map(ext=>join(handoff,pkg.artifacts.find(a=>a.path.endsWith(ext)).path));
		const {classpath,resolved}=await installMavenTasks(project,root,[{proof: pkg,paths,version: pkg.version}],env,false);
		const resolution=await ticketMavenResolution(project,resolved,pack);
		assert.deepEqual(resolution,row("jvm").resolution);
		const classes=join(project,"classes");
		await mkdir(classes);
		await writeFile(join(project,"Fields.java"),programs.java,{flag: "wx"});
		await writeFile(join(project,"Fields.kt"),programs.kotlin,{flag: "wx"});
		const run=(tool,args)=>runCopied(join(jdk,"bin",tool),args,project,env);
		await run("javac",["--release","22","-proc:none","-Werror","-cp",classpath,"-d",classes,"Fields.java"]);
		await run("java",[
			"-XX:ActiveProcessorCount=1","-Xmx384m","-cp",join(kotlin,"lib/*")
			, "org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",kotlin
			, "-jdk-home",jdk,"-no-stdlib","-no-reflect","-Werror","-jvm-target","22"
			, "-classpath",classpath,"-d",classes,"Fields.kt"
		]);
		await mkdir(installed,{recursive: true});
		await run("jlink",["-J-XX:ActiveProcessorCount=1","--add-modules","java.base","--output",join(release,"runtime")]);
		for(const file of resolved)
		{
			await mkdir(dirname(join(installed,file)),{recursive: true});
			await rename(join(project,"installed",file),join(installed,file));
		}
		const mains={java: "Fields",kotlin: "FieldsKt"},hosts={};
		const {facts}=row("jvm");
		for(const [host,main] of Object.entries(mains))
		{
			binaries[host]=sha256(await readFile(join(classes,main+".class")));
			assert.equal(binaries[host],facts[host].compiled);
			hosts[host]={program: sha256(programs[host]),runs: []};
		}
		await rename(classes,join(installed,"classes"));
		await rm(project,{recursive: true});
		let output=await runRelocatedJvm(release,root,Object.values(mains),resolved);
		for(const i of [0,1])for(const host of Object.keys(mains))
		{
			const expected=facts[host].runs[i],actual=output.slice(0,expected.length);
			assert.equal(actual,expected);
			hosts[host].runs.push(actual);
			output=output.slice(actual.length);
		}
		assert.equal(output,"");
		console.log(mode,route,"Java and Kotlin installed and relocated");
		return {archive: pack.archive,resolution,hosts,image: recursiveJvmRuntimeImage};
	}
	finally
	{await rm(root,{recursive: true});}
}

const {upload: id,bytes: size_in_bytes,digest}=parent.pins[route];
await withBoundedCandidateArchive({id,size_in_bytes,digest},saved,240,async handoff=>{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,packed.receipt);
	assert.equal(receipt.source.treeSha256,packed.tree);
	const pkg=target=>receipt.packages.find(p=>p.target===target);
	for(const target of ["maven","nuget"])assert.deepEqual(pkg(target).artifacts,packed.packages[target].artifacts);
	const dotnet=await nuget(handoff),jvm=await maven(handoff,pkg("maven"));
	const report={parent: sha256(canonicalJson(parent)),route,receipt: result.receiptSha256,binaries,dotnet,jvm};
	await writeFile(join(out,"ticket-fields-"+mode+"-"+route+".json"),canonicalJson(report),{flag: "wx"});
});

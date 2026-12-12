/** @file Run independent field and higher-order clients on the already verified Ticket release, without Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,delimiter,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {exchangeBindingHash,managedExchangeContract} from "./lib/candidate-exchange-placements.mjs";
import {managedFieldSites} from "./lib/candidate-managed-fields.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";

import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {ticketMavenResolution,ticketNugetResolution,ticketComposerResolution} from "./lib/managed-ticket-resolution.mjs";
const args=process.argv.slice(2),control=args[0]==="--historical-control",repair=args[0]==="--repair",successor=repair||control||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,group,inbox,dest,...extra]=successor?args.slice(1):args,selected=control?extra[0]:null;
const groups={jvm: ["java","kotlin"],dotnet: ["dotnet"],php: ["php-native"]},files={java: "Fields.java",kotlin: "Fields.kt",dotnet: "Fields.cs","php-native": "fields.php"};
assert.ok(checkout && (control?extra.length===1&&["ordinary","reviewed"].includes(selected):!extra.length) && (group==="--preflight"?!inbox && !dest:Object.hasOwn(groups,group) && inbox && dest));
const cwd=await realpath(checkout),load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),control?workshopPackageProduct:candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{installMavenTasks}=await load("tests/helpers/jvm-maven-installed.mjs");
const {installCopiedConsumer,runCopied,copiedCleanEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const {ownedDotnetRuntimeOnly}=await load("tests/helpers/owned-dotnet-installed.mjs"),{installOwnedPhpArchive}=await load("tests/helpers/owned-php-installed.mjs");
const sources={},bodies={},base=new URL("./fixtures/candidate-managed-fields/",import.meta.url);
for(const [host,file] of Object.entries(files))
{const b=await readFile(new URL(file,base),"utf8");sources[host]=sha256(b);bodies[host]=b;}
const review=(await load("tests/helpers/owned-aggregate-fixture.mjs")).leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true});
if(successor&&group==="--preflight")
{
	managedExchangeContract(review);for(const [h,src] of Object.entries(bodies))managedFieldSites(h,src);
	console.log("Verified the successor field contract, four public callers and stock installer imports");process.exit(0);
}
const donorRaw=await readFile(control?new URL("../docs/evidence/successor-c601940/managed-exchange-hosted.json",import.meta.url):successor?join(inbox,"../field-input.json"):new URL("../docs/evidence/candidate-226b7fe8/managed-exchange.json",import.meta.url)),donor=JSON.parse(donorRaw),original=sha256(donorRaw);
if(control)assert.equal(original,"cf41529ac5789876d3b7914e382792667fd858dfbbff1e60da45e86a892defab");
else if(successor)assert.deepEqual([donor.scope,donor.candidate,donor.verifier],["same-job-managed-exchange",candidate,process.env.GITHUB_SHA]);
else
{
	assert.equal(original,"91971b32796a29d4302e2cbd5cfd1afca0524e6799414e0ec918cb6dbfe6483d");
	assert.deepEqual([donor.candidate,donor.run,donor.job,donor.conclusion],[candidate,48160815516,147812504134,"success"]);
}
for(const p of Object.values(donor.packed)) assert.deepEqual(managedExchangeContract(review),p.contract);
if(group==="--preflight")
{console.log("Verified original donor, reviewed callable ownership contract, four callers and installer entry points");process.exit(0);}
const verifier=control?null:process.env.GITHUB_SHA;if(!control)assert.match(verifier,/^[0-9a-f]{40}$/u);
const expected="0,43,44,2,2,3,4\n40,43,44,2,42,43,44\n4294967294,43,44,2,0,1,2\n";
const outputs=s=>{assert.equal(s,expected);return s;},digest=async p=>sha256(await readFile(p)),env=process.env;
const cleanEnv={...copiedCleanEnvironment,LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"},rows={};
const run=async(bin,args,where,e)=>{const r=await runCopied(bin,args,where,e);assert.equal(r.stderr,"");return r.stdout;};
const verifyModel=(bytes,p)=>{assert.equal(sha256(bytes),p.model);const m=JSON.parse(bytes);assert.equal(exchangeBindingHash(m.bindingIr),p.binding);assert.deepEqual(managedExchangeContract(m.bindingIr),p.contract);};
for(const route of control?[selected]:["ordinary","reviewed"])
{
	const handoff=control?resolve(inbox):join(resolve(inbox),route),p=donor.packed[route],{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,p.receipt);assert.equal(receipt.source.treeSha256,p.tree);
	const target={jvm: "maven",php: "php-native",dotnet: "nuget"}[group],pkg=receipt.packages.find(q=>q.target===target),packed=p.packages[target];assert.deepEqual(pkg.artifacts,packed.artifacts);
	const root=await mkdtemp(join(tmpdir(),"installed-tariff-fields-")),deployed=join(root,"deployed"),moved=join(root,"moved"),archive=join(handoff,pkg.artifacts[0].path);
	const facts={};let resolution;console.log(route+"/"+group+" original receipt "+result.receiptSha256);
	try
	{
		if(group==="jvm")
		{
			const jdk=env.JAVA_HOME,bin=n=>join(jdk,"bin",n),kotlin=env.LEAN_BRIDGE_KOTLIN_HOME,project=join(root,"application");
			await copyFile(join(cwd,"tests/fixtures/jvm-sync-io/settings.xml"),join(root,"settings.xml"));
			const path=e=>join(handoff,pkg.artifacts.find(a=>a.path.endsWith(e)).path);
			const {classpath,resolved}=await installMavenTasks(project,root,[{proof: pkg,paths: [path(".jar"),path(".pom")],version: pkg.version}],env,false);
			if(repair||control)resolution=await ticketMavenResolution(project,resolved,packed);
			const classes=join(project,"classes");await mkdir(classes);const jars=classpath.split(delimiter),component=jars.find(j=>basename(j)==="tariff-quotes-1.0.0.jar");assert.equal(await digest(component),packed.archive);
			verifyModel(execFileSync("unzip",["-p",component,"META-INF/lean-bridge/component/model.json"],{maxBuffer: 16<<20}),p);
			for(const h of groups.jvm) await copyFile(new URL(files[h],base),join(project,files[h]));
			await runCopied(bin("javac"),["--release","22","-proc:none","-Werror","-cp",classpath,"-d",classes,"Fields.java"],project,env);
			await runCopied(bin("java"),["-XX:ActiveProcessorCount=1","-Xmx384m","-cp",join(kotlin,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",kotlin,"-jdk-home",jdk,"-no-stdlib","-no-reflect","-Werror","-jvm-target","22","-classpath",classpath,"-d",classes,"Fields.kt"],project,env);
			const runtime=join(root,"jre"),java=join(runtime,"bin/java");await runCopied(bin("jlink"),["--add-modules","java.base","--output",runtime],root,env);
			const modules=(await run(java,["--list-modules"],root,cleanEnv)).trim();assert.equal(modules,"java.base@22.0.2");
			await mkdir(deployed);await rename(classes,join(deployed,"classes"));const copies={};
			for(const jar of jars)
			{copies[basename(jar)]=await digest(jar);await rename(jar,join(deployed,basename(jar)));}
			// Same offline Kotlin/annotations dependencies as the original accepted installation.
			const expectedJars=successor?Object.fromEntries([["tariff-quotes-1.0.0.jar",packed.archive],...Object.entries(callbackJvmLibraries).map(([k,v])=>[basename(k),v])]):donor.callers.jvm.facts[route].java.hostFacts.deployed;
			assert.equal(Object.keys(expectedJars).length,3);assert.deepEqual(copies,expectedJars);await rm(project,{recursive: true});
			for(const [index,place] of [deployed,moved].entries())
			{
				if(index) await rename(deployed,moved);
				for(const h of groups.jvm)
				{
					const main=h==="java"?"Fields":"FieldsKt",scratch=await mkdtemp(join(root,"jvm-tmp-"));
					const output=await run(java,["--enable-native-access=ALL-UNNAMED","-XX:ActiveProcessorCount=1","-Djava.io.tmpdir="+scratch,"-cp",["classes",...Object.keys(copies)].join(delimiter),main],place,cleanEnv);
					await rm(scratch,{recursive: true});facts[h]??={program: sources[h],compiled: await digest(join(place,"classes",main+".class")),modules,jars: copies,runs: []};facts[h].runs.push(outputs(output));
				}
			}
		}
		else if(group==="dotnet")
		{
			const host="dotnet",consumer=join(root,"consumer"),cs=bodies[host],parseResult=s=>({checks: 3,output: outputs(s)});
			const installed=await installCopiedConsumer({profile: host,consumer,handoff,packages: [pkg],environment: env,fixture: {source: ()=>cs,parseResult,expectedChecks: 3,dropFeedAfterRestore: true}});
			assert.equal(installed.consumerSha256,sources[host]);const dir=join(consumer,"dotnet/packages",pkg.name,pkg.version);
			if(repair||control)resolution=await ticketNugetResolution(join(consumer,"dotnet"),packed);
			verifyModel(await readFile(join(dir,"lean-bridge/component/model.json")),p);
			await rename(join(consumer,"dotnet/out"),deployed);await rm(consumer,{recursive: true});
			const d=await ownedDotnetRuntimeOnly(join(root,"runtime-only"),env.LEAN_BRIDGE_DOTNET),out=where=>run(d.executable,["Consumer.dll"],where,{...d.env,DOTNET_PROCESSOR_COUNT: "1",LEAN_NUM_THREADS: "1"});
			const a=outputs(await out(deployed));await rename(deployed,moved);const b=outputs(await out(moved));
			facts[host]={program: sources[host],compiled: await digest(join(moved,"Consumer.dll")),runtime: await digest(d.executable),runs: [a,b]};
		}
		else
		{
			const host="php-native",dir=join(root,"installation");await mkdir(dir);
			const {deployment,environment,php,runtimeOptions,evidence: e}=await installOwnedPhpArchive({root: dir,archive,pkg: {name: pkg.name,version: pkg.version,sha256: packed.archive},environment: env});
			if(repair||control)resolution=ticketComposerResolution(e,packed);
			verifyModel(await readFile(join(deployment,"vendor",pkg.name,"lean-bridge/component/model.json")),p);
			await copyFile(new URL(files[host],base),join(deployment,files[host]));const out=where=>run(php,[...runtimeOptions,files[host]],where,environment);
			const a=outputs(await out(deployment));await rename(deployment,moved);const b=outputs(await out(moved));
			assert.ok(e.offline && e.scriptsDisabled && e.lockedInstall && e.compilerFree);facts[host]={program: sources[host],runtime: e.hostSha256,composer: e.composerSha256,lock: e.lockSha256,runs: [a,b]};
		}
		rows[route]={tree: p.tree,receipt: p.receipt,component: p.component,archive: packed.archive,facts,...repair||control?{resolution}:{}};
		console.log(route+"/"+group+" relocated fields "+sha256(canonicalJson(rows[route])));
	}
	finally
	{await rm(root,{recursive: true});}
}
clean();const record=canonicalJson({schemaVersion: 1,candidate,verifier,group,original,sources,rows,...control?{scope: "historical-installed-ticket-control",toolsProduct: workshopPackageProduct}:{}});
await mkdir(resolve(dest));await writeFile(join(resolve(dest),"report.json"),record,{flag: "wx"});console.log(group+" fields report "+sha256(record));

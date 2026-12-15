/** @file Execute public Java/Kotlin Unit callback observations using previously accepted candidate Maven archives. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,open,readFile,realpath,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,delimiter,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {verifyPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkJvmUnitLog,unitCallbackContract,unitRoutes,unitImage} from "./lib/candidate-jvm-unit.mjs";
import {fetchUnitMavenSeed,installUnitMaven} from "./lib/successor-jvm-unit-install.mjs";
import {jvmTools} from "../tests/helpers/type-corpus-jvm-tools.mjs";
import {jvmCorpusClaims,verifiedRepairedJvmCases} from "./lib/successor-jvm-corpus.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor";if(successor)args.shift();
const [zipPath,jdkPath,kotlinPath,dest,...extra]=args;assert.ok(dest && !extra.length,"Expected original ZIP, JDK 22, Kotlin compiler distribution, new receipt path");
const zip=await realpath(zipPath),jdk=await realpath(jdkPath),kotlin=await realpath(kotlinPath),out=resolve(dest);
const root=fileURLToPath(new URL("../",import.meta.url)),dir=join(root,"docs/evidence/candidate-226b7fe8"),fixtures=join(root,"tests/fixtures/candidate-unit-consumers");
const earlier=join(root,"docs/evidence/successor-c601940/jvm-corpus-hosted.json");
const baseBytes=await readFile(repair?join(root,"docs/evidence/package-repair-f3376a0/jvm-corpus-hosted.json"):successor?earlier:join(dir,"jvm-partial-corpus.json")),base=JSON.parse(baseBytes);
if(repair)verifiedRepairedJvmCases(await readFile(earlier),baseBytes);
else if(successor)
{
	assert.equal(sha256(baseBytes),"5e24a4b577e366b43c10d340f6e1ac4d85b653fd56222a2b69e8121b37a655df");
	assert.deepEqual(jvmCorpusClaims(base),base.positions);
}
else
{
	const ledger=JSON.parse(await readFile(join(dir,"ledger.json")));
	assert.equal(sha256(baseBytes),ledger.jvmPartial["jvm-partial-corpus"]);assert.equal(base.candidate,corpusCandidate);assert.equal(base.scope,"partial-jvm-callables-compounds");
}
const a=successor?{id: base.hosted.upload,apiDigest: base.hosted.digest,sha256: base.hosted.digest.slice(7)}:base.hosted.artifact;
assert.equal("sha256:"+await archiveDigest(zip),a.apiDigest);assert.equal(a.apiDigest,"sha256:"+a.sha256);
if(repair)
{
	const raw=execFileSync("unzip",["-p",zip,"callables/second/shared-archives.json"]),refs=JSON.parse(raw);
	assert.equal(sha256(raw),base.sharedArchives.callables);assert.equal(raw.toString(),canonicalJson(refs));
	assert.deepEqual(refs,Object.fromEntries(base.results.callables.flatMap(r=>r.artifacts.map(({path,...facts})=>[r.path+"/handoff/"+path,facts]))));
	const entries=execFileSync("unzip",["-Z1",zip],{encoding: "utf8"}).trimEnd().split("\n");
	for(const p of Object.keys(refs))
	{
		assert.equal(entries.filter(e=>e==="callables/first/"+p).length,1);assert.ok(!entries.includes("callables/second/"+p));
	}
}
const docker=(args,timeout=90000)=>execFileSync("docker",args,{encoding: "utf8",timeout,maxBuffer: 2<<20}).trimEnd();
const image=docker(["image","inspect",unitImage,"--format","{{.Id}}"]);assert.match(image,/^sha256:[a-f0-9]{64}$/u);
const fs=await statfs(tmpdir());assert.ok(fs.bavail*fs.bsize>400*1024**2,"Use scratch with room for two JARs and a minimal JRE");
const scratch=await mkdtemp(join(tmpdir(),"lb-installed-unit-jvm-")),input=join(scratch,"input"),routes=[],caller={};
let container;
try
{
	await mkdir(input);const clean={HOME: scratch,PATH: "/unavailable",JAVA_HOME: jdk,LC_ALL: "C"};
	const java=join(jdk,"bin/java"),javac=join(jdk,"bin/javac"),stdlib=join(kotlin,"lib/kotlin-stdlib.jar");
	const jvmArgs=["-XX:ActiveProcessorCount=1","-Xmx320m"];
	const run=(bin,args)=>execFileSync(bin,args,{cwd: scratch,env: clean,timeout: 120000,encoding: "utf8"});
	run(join(jdk,"bin/jlink"),["-J-XX:ActiveProcessorCount=1","-J-Xmx256m","--add-modules","java.base,jdk.unsupported,java.logging","--no-header-files","--no-man-pages","--output",join(input,"jre")]);
	const runner=successor?"run-jvm-resolved.sh":"run-jvm.sh";
	if(!successor)await cp(stdlib,join(input,"kotlin-stdlib.jar"));await cp(join(fixtures,runner),join(input,"run.sh"));
	for(const p of ["UnitCaller.java","UnitCaller.kt",runner]) caller[p]=sha256(await readFile(join(fixtures,p)));
	const select=successor?await jvmTools({LEAN_BRIDGE_JAVA: java,LEAN_BRIDGE_JAVAC: javac,LEAN_BRIDGE_MAVEN: process.env.LEAN_BRIDGE_MAVEN}):null;
	const seed=successor&&process.env.LEAN_BRIDGE_JVM_UNIT_SEED?await realpath(process.env.LEAN_BRIDGE_JVM_UNIT_SEED):join(scratch,"plugin-seed");
	let files;const reports={};
	if(successor)for(const pass of ["first","second"])
	{
		const bytes=execFileSync("unzip",["-p",zip,"callables/"+pass+"/report.json"],{maxBuffer: 8<<20});assert.equal(sha256(bytes),base.passes.callables[pass].report);
		for(const r of JSON.parse(bytes).reports)
		{
			if(!files)files=r.jvm.dependencies.files;else assert.deepEqual(r.jvm.dependencies.files,files);
			const observation={resolvedDependencies: r.jvm.resolvedDependencies,archiveSha256: r.jvm.archiveSha256,pomSha256: r.jvm.pomSha256};
			if(reports[r.path])assert.deepEqual(reports[r.path],observation);else reports[r.path]=observation;
		}
	}
	if(successor&&!process.env.LEAN_BRIDGE_JVM_UNIT_SEED)await fetchUnitMavenSeed(seed,files);
	assert.deepEqual(base.results.callables.map(x=>x.path),unitRoutes);
	for(const old of base.results.callables)
	{
		const route=old.path,deployment=join(input,route),classes=join(deployment,"classes"),repo=join(deployment,"org/leanbridge/callables/1.0.0");await mkdir(repo,{recursive: true});await mkdir(classes);
		const handoff=join(scratch,"handoff-"+route);await mkdir(join(handoff,"archives"),{recursive: true});
		const [jar,pom]=old.artifacts;assert.deepEqual(old.artifacts.map(x=>x.path),["archives/callables-1.0.0.jar","archives/callables-1.0.0.pom"]);
		let contract;
		for(const pass of ["first","second"])
		{
			const prefix="callables/"+pass+"/"+route+"/",member=p=>execFileSync("unzip",["-p",zip,prefix+p],{maxBuffer: 10<<20});
			const rc=member("handoff/package-set-receipt.json");assert.equal(sha256(rc),old.receipt);
			const model=JSON.parse(member("model.json"));assert.equal(sha256(canonicalJson(model)),old.model);
			assert.equal(hashBindingIr(model.bindingIr),old.bindingIr);contract=unitCallbackContract(model.bindingIr);
			for(const item of [jar,pom])
			{
				const target=join(handoff,item.path);
				// The repaired archive's authenticated second-build manifest references the identical first-build bytes.
				if(!repair||pass==="first")
				{
					const fd=await open(target,pass==="first"?"wx":"w");
					try
					{
						execFileSync("unzip",["-p",zip,prefix+"handoff/"+item.path],{stdio: ["ignore",fd.fd,"pipe"]});
					}
					finally
					{
						await fd.close();
					}
				}
				assert.equal(await archiveDigest(target),item.sha256);if(!successor&&pass==="first") await cp(target,join(repo,basename(target)));
			}
			await writeFile(join(handoff,"package-set-receipt.json"),rc);await writeFile(join(handoff,"package-set-receipt.json.sha256"),member("handoff/package-set-receipt.json.sha256"));
			await verifyPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		}
		const resolved=successor?await installUnitMaven({project: join(scratch,"resolve-"+route),seed,tools: select,handoff,deploy: deployment,original: reports[route],files}):null;
		if(repair)assert.deepEqual(resolved,base.installs.callables[route]);
		await rm(handoff,{recursive: true});const installed=join(repo,basename(jar.path));
		const pkg=JSON.parse(execFileSync("unzip",["-p",installed,"META-INF/lean-bridge/package-receipt.json"]));assert.equal(pkg.glibcMinimumVersion,"2.38");
		const classpath=resolved?.paths.map(p=>join(deployment,p)).join(delimiter);
		run(javac,["-J-XX:ActiveProcessorCount=1","--release","22","-cp",classpath??installed,"-d",classes,join(fixtures,"UnitCaller.java")]);
		run(java,[...jvmArgs,"-cp",join(kotlin,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",kotlin,"-jdk-home",jdk,"-no-stdlib","-no-reflect","-Werror","-jvm-target","22","-classpath",classpath??installed+":"+stdlib,"-d",classes,join(fixtures,"UnitCaller.kt")]);
		routes.push({route,archive: jar.sha256,pom: pom.sha256,receipt: old.receipt,model: old.model,binding: old.bindingIr,runtime: old.runtime,contract,...resolved?{resolved}:{},classes: {java: sha256(await readFile(join(classes,"UnitCaller.class"))),kotlin: sha256(await readFile(join(classes,"UnitCallerKt.class")))}});
	}
	const cpu=process.env.LEAN_BRIDGE_NATIVE_REPLAY_CPU;
	container=docker(["create","--pull=never","--network=none","--cpus=1","--cpu-shares=64",...cpu?["--cpuset-cpus",cpu]:[],"--memory=768m","--pids-limit=96","--cap-drop=ALL","--security-opt=no-new-privileges","--user","65534:65534",unitImage,"/bin/sh","/input/run.sh"]);assert.match(container,/^[a-f0-9]{64}$/u);
	docker(["cp",input,container+":/input"]);
	const stdout=runCleanStockApplication("docker",["start","-a",container],{timeout: 180000,maxBuffer: 2<<20}).trimEnd();
	assert.equal(docker(["inspect","--format","{{.State.ExitCode}}",container]),"0");
	const observation=checkJvmUnitLog(stdout,routes),tools={jdk: run(java,["--version"]).split("\n")[0],javac: run(javac,["--version"]).trim(),stdlib: await archiveDigest(stdlib),kotlinCompiler: await archiveDigest(join(kotlin,"lib/kotlin-compiler.jar"))};
	if(successor)tools.mavenBoot=await archiveDigest(select.boot);
	const b=canonicalJson({schemaVersion: 1,candidate: successor?base.product:corpusCandidate,scope: (repair?"repaired":successor?"successor":"installed")+"-jvm-unit-callback-parameter",parent: sha256(baseBytes),upload: a.id,zip: a.sha256,image,distribution: unitImage,tools,caller,routes,stdout: sha256(stdout),observation});
	await writeFile(out,b,{flag: "wx"});console.log("Installed Unit callbacks: "+sha256(b));
}
finally
{
	try
	{if(container && /^[a-f0-9]{64}$/u.test(container)) docker(["rm","-f",container]);}finally
	{await rm(scratch,{recursive: true});}
}

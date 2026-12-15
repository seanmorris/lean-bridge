/** @file Install one Maven release offline, compile each real client separately, then discard the entire build directory. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {access,copyFile,cp,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,delimiter,join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";

export const jvmDialsTree="b759af7bfe04840c8261cee1ada53c58e1a593516c644bb83064ccdeb6c637c9";
export const jvmDialsInputs="0e8d5e0d2640548dc41c909dc1402298436cc3fc59f1f3efc451ebe13a15edc5";
const coord="org/example/dials/1.0.0/",pkgName="org.example:dials";
const clients={Java: ["InstalledCursor.java","JavaCursorWitness.java"],Kotlin: ["InstalledCursor.kt","KotlinCursorWitness.kt"]};
/**
 * Select the single package for this installed Dials client.
 *
 * @param packages - Verified package records.
 */
export function jvmDialsPackage(packages)
{
	assert.equal(packages.length,1);const [p]=packages;
	assert.deepEqual([p.role,p.target,p.ecosystem,p.profile,p.name,p.version,p.runtimeDelivery,p.requires],["component","maven","maven","native-jvm-io-v1",pkgName,"1.0.0","embedded",[]]);
	assert.deepEqual(p.artifacts.map(a=>a.path).sort(),["archives/dials-1.0.0.jar","archives/dials-1.0.0.pom"]);
	for(const a of p.artifacts)
	{assert.match(a.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);}
	return p;
}
/**
 * Check application output and final state for every caller.
 *
 * @param observed - Captured runs by client.
 * @param inputs - Authenticated caller sources.
 */
export function checkJvmDialsRuns(observed,inputs)
{
	assert.deepEqual(Object.keys(observed).sort(),["Java","Kotlin"]);
	for(const [lang,names] of Object.entries(clients))
	{
		const c=observed[lang],prefix=lang+":iterate:"+(lang==="Java"?"71307:2":"61206:1");
		assert.match(c.classSha256,/^[a-f0-9]{64}$/u);
		const sources=Object.fromEntries(names.map(n=>[n,sha256(inputs.clients[n])]));
		const stdout=prefix+"\nitem:0\nDials.checkedNext:step:exhausted=true";
		assert.deepEqual(c,{
			classSha256: c.classSha256,sources
			, iterate: {stdout,state: "closed"}
			, shutdown: {stdout: lang+":shutdown:10100:0",state: "closed"}
		});
	}
	assert.notEqual(observed.Java.classSha256,observed.Kotlin.classSha256);
}
/**
 * Install the original client and exercise its isolated runtime.
 *
 * @param handoff - Release directory.
 * @param packages - Verified package records.
 * @param inputs - Source and installer helpers.
 * @param ir - Binding IR bytes.
 * @param ev - Elaboration evidence.
 * @param options - Repeat each observation after relocation.
 */
export async function installJvmDials(handoff,packages,inputs,ir,ev,options={})
{
	const {repeatRelocated=false}=options;
	const p=jvmDialsPackage(packages),scratch=await mkdtemp(join(tmpdir(),"jvm-dials-")),env=process.env;
	const {runNativeTool: run}=await inputs.load("tests/helpers/native-effect-consumers.mjs");
	const java=env.LEAN_BRIDGE_JAVA,javac=env.LEAN_BRIDGE_JAVAC,maven=env.LEAN_BRIDGE_MAVEN,sdk=env.LEAN_BRIDGE_KOTLIN_HOME;
	const build=join(scratch,"build"),repo=join(build,"repo"),app=join(scratch,"app");
	try
	{
		await mkdir(build);await mkdir(app);
		await cp(env.LEAN_BRIDGE_JVM_IO_M2_SEED,repo,{recursive: true,mode: constants.COPYFILE_FICLONE});
		await assert.rejects(access(join(repo,"org/example/dials")),{code: "ENOENT"});
		const pom='<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion><groupId>app</groupId><artifactId>client</artifactId><version>1</version><dependencies><dependency><groupId>org.example</groupId><artifactId>dials</artifactId><version>1.0.0</version></dependency></dependencies></project>';
		await writeFile(join(build,"pom.xml"),pom,{flag: "wx"});
		const flags=["--offline","--batch-mode","--quiet","--no-transfer-progress","-s",resolve("tests/fixtures/jvm-sync-io/settings.xml"),"-Dmaven.repo.local="+repo];
		const jar=p.artifacts.find(a=>a.path.endsWith(".jar")),external=p.artifacts.find(a=>a.path.endsWith(".pom"));
		await run(maven,[...flags,"org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file","-Dfile="+join(handoff,jar.path),"-DpomFile="+join(handoff,external.path)],build,env);
		await run(maven,[...flags,"org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath","-Dmdep.outputFile=deps"],build,env);
		const paths=(await readFile(join(build,"deps"),"utf8")).trim().split(delimiter),relativeJars=paths.map(path=>relative(repo,path));
		const resolved={...callbackJvmLibraries,[coord+basename(jar.path)]: jar.sha256};
		assert.deepEqual([...relativeJars].sort(),Object.keys(resolved).sort());
		for(const [i,path] of paths.entries())assert.equal(sha256(await readFile(path)),resolved[relativeJars[i]]);
		const jarPath=join(repo,coord,basename(jar.path)),pomBytes=await readFile(join(repo,coord,basename(external.path)));
		assert.equal(sha256(pomBytes),external.sha256);
		const member=n=>execFileSync("unzip",["-p",jarPath,n],{maxBuffer: 4<<20});
		const meta="META-INF/lean-bridge/",inner=member(meta+"package-receipt.json"),record=JSON.parse(inner);
		assert.equal(inner.toString(),canonicalJson(record));assert.deepEqual(member("META-INF/maven/org.example/dials/pom.xml"),pomBytes);
		assert.deepEqual(member(meta+"binding-ir.json"),ir);assert.deepEqual(member(meta+"elaboration.json"),ev);
		assert.deepEqual([record.kind,record.profile,record.name,record.runtimeIdentity,record.namespace],["lean-bridge-jvm-io-package",p.profile,p.name,p.runtimeIdentity,"org.leanbridge.dials"]);
		const names=(await run("unzip",["-Z1",jarPath],build,env)).split("\n");assert.ok(!names.some(n=>/TaskReactor|TaskPort|Delivery\.class$/u.test(n)));
		const facades={};for(const n of ["Api","LeanCursor","kotlin/Api","kotlin/LeanSequence"])
		{
			const key="org/leanbridge/dials/"+n+".class";facades[n]=sha256(member(key));assert.equal(facades[n],record.files[key].sha256);
		}
		const classpath=paths.join(delimiter);
		for(const [name,b] of Object.entries(inputs.clients))await writeFile(join(build,name),b,{flag: "wx"});
		const toolRelease=await run(javac,["--version"],build,env);assert.match(toolRelease,/^javac 22\.0\.2$/u);
		const kotlin=JSON.parse(member(meta+"compilers.json")).kotlin;assert.equal(kotlin.standardLibraryVersion,"2.2.0");assert.match(kotlin.version,/kotlinc-jvm 2\.2\.0 /u);
		for(const [lang,files] of Object.entries(clients))
		{
			const classes=join(build,lang);await mkdir(classes);
			if(lang==="Java")await run(javac,["--release","22","-proc:none","-cp",classpath,"-d",classes,"Observe.java",...files],build,env);
			else await run(java,["-XX:ActiveProcessorCount=1","-Xmx384m","-cp",join(sdk,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",sdk,"-jdk-home",env.JAVA_HOME,"-no-stdlib","-no-reflect","-Werror","-jvm-target","22","-classpath",classpath,"-d",classes,...files],build,env);
			await rename(classes,join(app,lang));
		}
		const runtime=repeatRelocated?join(env.LEAN_BRIDGE_DIALS_JRE,"bin/java"):java;
		if(repeatRelocated)
		{
			assert.equal(await run(runtime,["--list-modules"],scratch,{LANG: "C",PATH: "/no-build-tools"}),"java.base@22.0.2");
			await assert.rejects(access(join(env.LEAN_BRIDGE_DIALS_JRE,"bin/javac")),{code: "ENOENT"});
			await mkdir(join(app,"lib"));
			assert.equal(new Set(relativeJars.map(n=>basename(n))).size,relativeJars.length);
			for(const path of paths)await copyFile(path,join(app,"lib",basename(path)));
		}
		else await rename(repo,join(app,"repo"));
		await rm(build,{recursive: true});await assert.rejects(access(build),{code: "ENOENT"});
		const launch=async root=>{
			const observations={},jars=relativeJars.map(n=>repeatRelocated?join(root,"lib",basename(n)):join(root,"repo",n));
			for(const [i,path] of jars.entries())assert.equal(sha256(await readFile(path)),resolved[relativeJars[i]]);
			for(const [lang,files] of Object.entries(clients))
			{
				const main=lang+"CursorWitness",classes=join(root,lang),obs={classSha256: sha256(await readFile(join(classes,main+".class"))),sources: Object.fromEntries(files.map(n=>[n,sha256(inputs.clients[n])]))};
				const cp=[classes,...jars].join(delimiter);
				for(const mode of ["iterate","shutdown"])
				{
					const home=await mkdtemp(join(scratch,"client-"));await writeFile(join(home,"state"),"open",{flag: "wx"});
					const isolated={HOME: home,PATH: "/no-build-tools",TMPDIR: home,LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"};
					const args=["-XX:ActiveProcessorCount=1","-XX:+UseSerialGC","-Xmx160m","-Djava.io.tmpdir="+home,"--enable-native-access=ALL-UNNAMED","-cp",cp,main,mode];
					const stdout=runCleanStockApplication(runtime,args,{cwd: home,env: isolated,timeout: 90000,maxBuffer: 4<<20}).trim();
					obs[mode]={stdout,state: await readFile(join(home,"state"),"utf8")};
				}
				observations[lang]=obs;
			}
			checkJvmDialsRuns(observations,inputs);return observations;
		};
		const observations=await launch(app),extra={};
		if(repeatRelocated)
		{
			const moved=join(scratch,"relocated");await rename(app,moved);await assert.rejects(access(app),{code: "ENOENT"});
			extra.relocated=await launch(moved);assert.deepEqual(extra.relocated,observations);
			extra.runtimeModules=["java.base@22.0.2"];
		}
		return {resolved,facades,inner: sha256(inner),applicationPom: sha256(pom),javac: toolRelease,kotlin: kotlin.version,observations,...extra};
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}

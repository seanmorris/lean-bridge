/** @file Install the released nullable JVM component by coordinate and run ordinary Java and Kotlin deployments. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {constants} from "node:fs";
import {access,copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {delimiter,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {jvmTools,javaCompilerOptions,kotlinCompilerOptions} from "../../tests/helpers/type-corpus-jvm-tools.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {lockedMavenRecord,readMavenLock} from "./candidate-jvm-maven-prerequisites.mjs";
import {installUnitMaven} from "./successor-jvm-unit-install.mjs";

const packages={
	"host-null": ["host-null-demo","host_null_demo","d40bbf440828e16d945cd2fe3d645527d11ea2da2fd1bc247fafa58d1c14e482"]
	, subtype: ["callbacksubtypes","callbacksubtypes","077790f37861d8688081c7a766ca42e5f76115ea26a2aacdbcd318b3678e19de"]
	, fin: ["reviewedcallbacks","reviewedcallbacks","1f592ff8763e9650b779df78a7601eb8344f947144c3926e92c25d3026029cc0"]
};
const select=kind=>{assert.ok(Object.hasOwn(packages,kind));return packages[kind];};
const probes={java: "a294e88b7ae72debaf82d0f4b41ff48b6f0847f360854d555f1e4d8dcf6b11ce",kotlin: "e269961be49078ce308e17dc10921f5fadc41564a25a1c8b472480d29d686d5a"};
const apiFile=(p,kind="host-null")=>"org/leanbridge/"+select(kind)[1]+"/"+(p==="java"?"":"kotlin/")+"Api.class";
const digest=async p=>sha256(await readFile(p));
/** Load the pinned compiler fixtures and vendor lock before the expensive upstream build. */
export async function verifyNullMavenInputs()
{
	for(const [p,ext] of [["java","java"],["kotlin","kt"]])
		assert.equal(sha256(await readFile(new URL("../../tests/fixtures/candidate-jvm-null/Bounds."+ext,import.meta.url))),probes[p]);
	const {files}=lockedMavenRecord(await readMavenLock());assert.equal(Object.keys(files).length,460);
}
/**
 * Check a Maven resolution against both original shipped files, with only the component named
 * by the application. The two transitive Kotlin dependencies come from the public component POM.
 *
 * @param r - Observed dependency resolution.
 * @param jar - Original JAR digest.
 * @param pom - Original POM digest.
 * @param kind - Which original public package was requested.
 */
export function checkNullMavenResolution(r,jar,pom,kind="host-null")
{
	const [pkg,,consumerPom]=select(kind),coordinate="org.leanbridge:"+pkg+":1.0.0",member="org/leanbridge/"+pkg+"/1.0.0/"+pkg+"-1.0.0.jar";
	assert.deepEqual(r.direct,[coordinate]);assert.equal(r.installedPom,pom);
	assert.deepEqual(r.paths,[member,...Object.keys(callbackJvmLibraries)]);
	assert.deepEqual(r.closure,{[member]: jar,...callbackJvmLibraries});
	assert.deepEqual([r.seedFiles,r.seed,r.consumerPom],[460,"c6ab7a5e304bf7aa69323cb5efc8aacb64b3c2a99b631bf321bba3e153c49807",consumerPom]);
}
/**
 * Tie a relocated executable to its actual source, resolved dependencies, compiled classes
 * and independent boundary probe. A copied JAR on a manual classpath is insufficient.
 *
 * @param r - One offline Java and Kotlin consumer run.
 * @param jar - Authenticated JAR.
 * @param pom - Authenticated POM.
 * @param callers - Digests of the original public callers.
 * @param apis - The two class files read independently from the JAR.
 */
export function checkNullMavenDeployment(r,jar,pom,callers,apis)
{
	assert.deepEqual([r.archive,r.pom,Object.keys(r.profiles).sort()],[jar,pom,["java","kotlin"]]);
	assert.match(r.versions.javac,/^javac 22\.0\.2\b/u);for(const k of ["java","maven","kotlin"])assert.match(r.versions[k],/^[a-f0-9]{64}$/u);
	for(const p of ["java","kotlin"])
	{
		const v=r.profiles[p],main=p==="java"?"Consumer.class":"ConsumerKt.class";
		checkNullMavenResolution(v.resolved,jar,pom);assert.deepEqual([v.caller,v.probe],[callers[p],probes[p]]);
		const outputs={...v.resolved.closure};for(const [path,h] of Object.entries(v.classes))
		{
			assert.ok(/^(?:Consumer(?:Kt)?(?:\$[a-zA-Z0-9_$]+)?|Bounds)\.class$/u.test(path)||path==="META-INF/main.kotlin_module");
			assert.match(h,/^[a-f0-9]{64}$/u);outputs["classes/"+path]=h;
		}
		assert.ok(Object.hasOwn(v.classes,main)&&Object.hasOwn(v.classes,"Bounds.class"));assert.equal(sha256(canonicalJson(outputs)),v.deployed);
		assert.match(apis[apiFile(p)],/^[a-f0-9]{64}$/u);
		assert.deepEqual(v.first,{stdout: "host-null-"+p+":22\n",boundary: "host-null-"+p+":2-bounds:2-refusals:recovered\n",api: apis[apiFile(p)]});assert.deepEqual(v.relocated,v.first);
	}
	assert.deepEqual(r.profiles.java.resolved,r.profiles.kotlin.resolved);
}
/**
 * Compile each application in its own project and run it twice, without providing a Lean
 * tool, shared runtime, external classpath or application sources at runtime.
 *
 * @param opts - Original component package pair, pinned caller sources and selected host tools.
 * @param opts.handoff - Verified Maven package-set handoff containing both release files.
 * @param opts.pkg - Component entry from the package-set receipt.
 * @param opts.source - Read the fixed-product Java or Kotlin caller.
 * @param opts.environment - Explicit downstream tool and verified third-party seed paths.
 * @param opts.isolated - Deploy HostNull in the isolated JVM image instead of running the local VM.
 * @param kind - Fixed original public application and package coordinate.
 */
export async function runNamedNullMaven({handoff,pkg: original,source,environment=process.env,isolated=false},kind="host-null")
{
	const [pkg]=select(kind),base=pkg+"-1.0.0",nullable=kind==="host-null";
	assert.deepEqual([original.name,original.version,original.role,original.runtimeDelivery,original.requires],["org.leanbridge:"+pkg,"1.0.0","component","embedded",[]]);
	const ordered=["jar","pom"].map(ext=>original.artifacts.find(v=>v.path==="archives/"+base+"."+ext));assert.equal(original.artifacts.length,2);
	const [jar,pom]=ordered;assert.ok(jar&&pom);
	const tools=await jvmTools(environment),kotlin=dirname(dirname(await realpath(environment.LEAN_BRIDGE_KOTLINC)));
	const seed=await realpath(environment.LEAN_BRIDGE_HOST_NULL_MAVEN_SEED),{files}=lockedMavenRecord(await readMavenLock());
	const resolvedDependencies=Object.entries(callbackJvmLibraries).map(([mavenPath,h])=>({mavenPath,sha256: h}));
	const scratch=await mkdtemp(join(tmpdir(),"lb-stock-null-jvm-")),profiles={},apis={};
	const run=(bin,args,cwd,extra={})=>execFileSync(bin,args,{cwd,env: {PATH: "/unavailable",HOME: cwd,LC_ALL: "C",LANG: "C",...extra},timeout: 120000,encoding: "utf8",maxBuffer: 2<<20});
	try
	{
		const versions={javac: run(tools.javac,["--version"],scratch).trim(),java: await digest(tools.java),maven: await digest(tools.boot),kotlin: await digest(join(kotlin,"lib/kotlin-compiler.jar"))};
		assert.match(versions.javac,/^javac 22\.0\.2\b/u);
		for(const profile of ["java","kotlin"])
		{
			const api=apiFile(profile,kind);apis[api]=sha256(execFileSync("unzip",["-p",join(handoff,jar.path),api],{maxBuffer: 4<<20}));
			const java=profile==="java",ext=java?"java":"kt",build=join(scratch,"build"),app=join(scratch,"app"),moved=join(scratch,profile+"-moved");
			await mkdir(build);await mkdir(app);
			const feed=join(build,"feed"),archives=join(feed,"archives");await mkdir(archives,{recursive: true});
			for(const a of ordered)
			{await copyFile(join(handoff,a.path),join(feed,a.path),constants.COPYFILE_FICLONE);assert.equal(await digest(join(feed,a.path)),a.sha256);}
			const resolved=await installUnitMaven({artifact: pkg,project: join(build,"downstream"),seed,tools,handoff: feed,deploy: app,files,original: {resolvedDependencies,archiveSha256: jar.sha256,pomSha256: pom.sha256}});
			checkNullMavenResolution(resolved,jar.sha256,pom.sha256,kind);
			const caller=source(profile),probe=nullable?await readFile(new URL("../../tests/fixtures/candidate-jvm-null/Bounds."+ext,import.meta.url)):null;
			const mainSource="Consumer."+ext,bounds="Bounds."+ext,sources=[mainSource];await writeFile(join(build,mainSource),caller);
			if(probe)
			{await writeFile(join(build,bounds),probe);sources.push(bounds);}
			const classes=join(app,"classes");await mkdir(classes);const cp=resolved.paths.map(n=>join(app,n)).join(delimiter);
			if(java)run(tools.javac,["-J-XX:ActiveProcessorCount=1","-J-Xmx256m",...javaCompilerOptions,"-cp",cp,"-d",classes,...sources],build);
			else run(tools.java,["-XX:ActiveProcessorCount=1","-Xmx384m","-cp",join(kotlin,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",kotlin,"-jdk-home",tools.jdk,...kotlinCompilerOptions,"-classpath",cp,"-d",classes,...sources],build);
			const outputNames=await nativeArtifactPaths(classes),main=java?"Consumer":"ConsumerKt";
			assert.ok(outputNames.includes(main+".class"));assert.equal(outputNames.includes("Bounds.class"),nullable);assert.ok(outputNames.every(p=>p.endsWith(".class")||p==="META-INF/main.kotlin_module"));
			const outputs={...resolved.closure};for(const n of outputNames)outputs["classes/"+n]=await digest(join(classes,n));
			if(isolated)
			{
				assert.ok(nullable);const release=join(scratch,profile+"-release"),installed=join(release,"installed");
				assert.deepEqual(await nativeArtifactPaths(app),Object.keys(outputs).sort());
				for(const [path,h] of Object.entries(outputs))assert.equal(await digest(join(app,path)),h);
				await mkdir(release);await rename(app,installed);
				run(tools.jlink,["-J-XX:ActiveProcessorCount=1","--module-path",join(tools.jdk,"jmods"),"--add-modules","java.base","--no-header-files","--no-man-pages","--output",join(release,"runtime")],build);
				await rm(build,{recursive: true});await assert.rejects(access(app),{code: "ENOENT"});
				const {runRelocatedJvm,recursiveJvmRuntimeImage}=await import("./repaired-jvm-recursive-installs.mjs");
				const actual=await runRelocatedJvm(release,scratch,[main,"Bounds"],resolved.paths),lines=actual.trimEnd().split("\n");
				const result=at=>{
					const [s,b,apiHash]=lines.slice(at,at+3);
					assert.deepEqual([s,b,apiHash],["host-null-"+profile+":22","host-null-"+profile+":2-bounds:2-refusals:recovered","api:"+apis[api]]);
					return {stdout: s+"\n",boundary: b+"\n",api: apiHash.slice(4)};
				};
				assert.equal(lines.length,6);
				profiles[profile]={resolved,caller: sha256(caller),probe: sha256(probe),classes: Object.fromEntries(outputNames.map(n=>[n,outputs["classes/"+n]])),deployed: sha256(canonicalJson(outputs)),image: recursiveJvmRuntimeImage,first: result(0),relocated: result(3)};
				await rm(release,{recursive: true});continue;
			}
			const execute=async root=>{
				assert.deepEqual(await nativeArtifactPaths(root),Object.keys(outputs).sort());
				for(const [n,h] of Object.entries(outputs))assert.equal(await digest(join(root,n)),h,n);
				const home=await mkdtemp(join(scratch,"runtime-"));
				try
				{
					const args=["-XX:ActiveProcessorCount=1","-XX:+UseSerialGC","-Xmx160m","-Duser.home="+home,"-Djava.io.tmpdir="+home,"--enable-native-access=ALL-UNNAMED","-cp",[join(root,"classes"),...resolved.paths.map(n=>join(root,n))].join(delimiter)];
					const invoke=name=>runCleanStockApplication(tools.java,[...args,name],{
						cwd: home,env: {PATH: "/unavailable",HOME: home,LC_ALL: "C",LANG: "C"}
						, timeout: 120000,maxBuffer: 2<<20
					});
					const stdout=invoke(main);
					if(!nullable)
					{assert.equal(stdout,"callback-"+kind+"-remaining-ok:"+(kind==="fin"?19:14)+"\n");return {stdout};}
					const probeRun=invoke("Bounds"),boundary="host-null-"+profile+":2-bounds:2-refusals:recovered\n";
					assert.equal(stdout,"host-null-"+profile+":22\n");assert.equal(probeRun,boundary+"api:"+apis[api]+"\n");
					return {stdout,boundary,api: apis[api]};
				}
				finally
				{await rm(home,{recursive: true});}
			};
			const first=await execute(app);
			await rename(app,moved);await rm(build,{recursive: true});await assert.rejects(access(build),{code: "ENOENT"});await assert.rejects(access(app),{code: "ENOENT"});
			const relocated=await execute(moved);assert.deepEqual(relocated,first);
			profiles[profile]={resolved,caller: sha256(caller),...nullable?{probe: sha256(probe)}:{api: apis[api]},classes: Object.fromEntries(outputNames.map(n=>[n,outputs["classes/"+n]])),deployed: sha256(canonicalJson(outputs)),first,relocated};
		}
		const r={archive: jar.sha256,pom: pom.sha256,versions,profiles};
		if(nullable)checkNullMavenDeployment(r,jar.sha256,pom.sha256,Object.fromEntries(["java","kotlin"].map(p=>[p,sha256(source(p))])),apis);
		else assert.deepEqual(profiles.java.resolved,profiles.kotlin.resolved);
		return r;
	}
	finally
	{await rm(scratch,{recursive: true});}
}

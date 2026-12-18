/** @file Independently restore Workshop by Maven coordinates; compile and run the unmodified field callers. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {captureCorpusCompiler} from "../../tests/helpers/type-corpus-compiler.mjs";
import {jvmRun,jvmTools} from "../../tests/helpers/type-corpus-jvm-tools.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {lockedMavenRecord,readMavenLock} from "./candidate-jvm-maven-prerequisites.mjs";
import {installUnitMaven} from "./successor-jvm-unit-install.mjs";
import {recursiveJvmRuntimeImage,runRelocatedJvm} from "./repaired-jvm-recursive-installs.mjs";

/**
 * Reinstall the JVM host field packages and compare the original consumers.
 *
 * @param options - JVM handoff, original client sources and installation controls.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.pack - Published package and its verified metadata.
 * @param options.installed - Observed deployment of the published package.
 * @param options.get - Read a pinned source file by path.
 * @param options.controls - Original installation controls.
 */
export async function reinstallJvmHostFields({handoff,pack,installed,get,controls})
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-workshop-fields-"));
	try
	{
		const release=join(scratch,"release"),deploy=join(release,"installed"),classes=join(deploy,"classes"),project=join(scratch,"consumer");
		await mkdir(classes,{recursive: true});
		const tools=await jvmTools(process.env),sdk=await realpath(process.env.LEAN_BRIDGE_KOTLIN_HOME);
		const seed=await realpath(process.env.LEAN_BRIDGE_HOST_NULL_MAVEN_SEED),{files}=lockedMavenRecord(await readMavenLock());
		const dependencies=Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}));
		const resolution=await installUnitMaven({
			project,seed,tools,handoff,deploy,files,artifact: "workshop"
			, original: {archiveSha256: pack.jar,pomSha256: pack.pom,resolvedDependencies: dependencies}});
		assert.deepEqual(resolution.closure,installed.closure);assert.equal(resolution.installedPom,installed.resolvedPom);
		const clean={PATH: "/unavailable",HOME: join(project,"home"),LC_ALL: "C.UTF-8"};
		const cp=[classes,...resolution.paths.map(p=>join(deploy,p))].join(":");
		const ja=["-J-XX:ActiveProcessorCount=1","--release","22","-proc:none","-Xlint:unchecked","-Werror","-cp",cp,"-d",classes];
		const launch=["-XX:ActiveProcessorCount=1","-Xmx384m","-cp",join(sdk,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",sdk,"-jdk-home",tools.jdk];
		const kt=[...launch,"-no-stdlib","-no-reflect","-Werror","-jvm-target","22","-classpath",cp,"-d",classes];
		assert.equal((await jvmRun(tools.javac,["-version"],project,clean)).stdout.trim(),"javac 22.0.2");
		assert.match((await jvmRun(tools.java,[...launch,"-version"],project,clean)).stderr,/kotlinc-jvm 2\.2\.0 /u);
		const sources={},rejections={};
		for(const file of ["Installed.java","Installed.kt","WrongMeter.java","WrongMeter.kt"])
		{
			const path="tests/fixtures/jvm-host-record/"+file,src=get(path);sources[file]=sha256(src);assert.equal(sources[file],controls[path]);
			await writeFile(join(project,file),src,{flag: "wx"});
			const java=file.endsWith(".java"),tool=java?tools.javac:tools.java,args=[...java?ja:kt,file];
			if(file.startsWith("Installed"))await jvmRun(tool,args,project,clean);
			else
			{
				const {code,stderr}=await captureCorpusCompiler(tool,args,project,clean);assert.equal(code,1);
				const pattern=java?/Pair<Object> cannot be converted to Pair<Meter>/gu:/argument type mismatch/giu;
				assert.equal([...stderr.matchAll(pattern)].length,1);assert.equal((stderr.match(/error:/gu)||[]).length,1);
				rejections[file]=java?"Pair<Object> cannot be converted to Pair<Meter>":"argument type mismatch";
			}
		}
		const compiled={};for(const name of await nativeArtifactPaths(classes))compiled[name]=sha256(await readFile(join(classes,name)));
		assert.deepEqual(compiled,installed.classes);
		await jvmRun(tools.jlink,["-J-XX:ActiveProcessorCount=1","--module-path",join(tools.jdk,"jmods"),"--add-modules","java.base","--no-header-files","--no-man-pages","--output",join(release,"runtime")],project,clean);
		await rm(project,{recursive: true});
		const mains=["Installed","InstalledKt"],lines=(await runRelocatedJvm(release,scratch,mains,resolution.paths)).trimEnd().split("\n");
		assert.deepEqual(lines,[...mains,...mains].map(n=>installed.observations[n]));
		const stages=Object.fromEntries(["installed","relocated"].map((s,i)=>[s,Object.fromEntries(mains.map((m,j)=>[m,lines[2*i+j]]))]));
		return {resolution,sources,rejections,compiled,stages,image: recursiveJvmRuntimeImage};
	}finally
	{await rm(scratch,{recursive: true});}
}

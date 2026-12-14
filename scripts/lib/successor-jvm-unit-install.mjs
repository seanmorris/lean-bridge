/** @file Resolve the verified Maven component by coordinate in an offline project, including its transitive dependencies. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,mkdir,readFile,stat,writeFile} from "node:fs/promises";
import {delimiter,dirname,join,relative} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {jvmConsumerPom,jvmMaven,mavenGoals,mavenSettings} from "../../tests/helpers/type-corpus-jvm-tools.mjs";
import {archiveDigest} from "./candidate-oracle-handoff.mjs";

/**
 * Fetch only Maven Central blobs whose exact bytes were recorded in the authenticated original.
 *
 * @param seed - New verifier-owned directory outside both downstream applications.
 * @param files - Third-party plugin and library files in the authenticated Maven report.
 */
export async function fetchUnitMavenSeed(seed,files)
{
	const entries=Object.entries(files);
	assert.ok(entries.length>0&&entries.length<=600);
	assert.ok(entries.reduce((n,[,f])=>n+f.bytes,0)<=32<<20);
	await mkdir(seed);
	for(const [path,info] of entries)
	{
		assert.ok(path.split("/").every(p=>/^[a-zA-Z0-9_+-][a-zA-Z0-9.+_-]*$/u.test(p))&&!path.startsWith("org/leanbridge/")&&!path.includes("SNAPSHOT"));
		assert.match(path,/\.(jar|pom)(\.sha1)?$/u);
		assert.ok(Number.isSafeInteger(info.bytes)&&info.bytes>0&&info.bytes<=10<<20);assert.match(info.sha256,/^[0-9a-f]{64}$/u);
		const response=await fetch("https://repo.maven.apache.org/maven2/"+path,{redirect: "error",signal: AbortSignal.timeout(30000)});
		assert.equal(response.status,200,path);const chunks=[];let size=0;
		for await(const b of response.body)
		{size+=b.length;assert.ok(size<=info.bytes,path);chunks.push(b);}
		const bytes=Buffer.concat(chunks);assert.equal(size,info.bytes,path);assert.equal(sha256(bytes),info.sha256,path);
		const file=join(seed,path);await mkdir(dirname(file),{recursive: true});await writeFile(file,bytes,{flag: "wx"});
	}
}

/**
 * Use unmodified Maven with only the component named in the application POM. Copy its resolved classpath unchanged.
 *
 * @param options - Verified Maven seed, pinned tools, original handoff, fresh project and deployment directories.
 */
export async function installUnitMaven(options)
{
	const {project,seed,tools,handoff,deploy,original,files,artifact="callables"}=options;
	assert.ok(["callables","structured","compounds","collections","aliases","variants","specialized","host-null-demo","callbacksubtypes","reviewedcallbacks","nestedcheckedrecords","owned-checked-records","owned-checked-records-result-only","directprooferasure","native-fin","dependentfin","optionalparameters","finreplies","workshop","structuralsubtypes"].includes(artifact));
	const repo=join(project,"repository"),jar=artifact+"-1.0.0.jar",pom=artifact+"-1.0.0.pom",coordinate="org.leanbridge:"+artifact;
	const dependencies=original.resolvedDependencies,member="org/leanbridge/"+artifact+"/1.0.0/"+jar;
	assert.deepEqual(dependencies.map(x=>x.mavenPath),["org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar","org/jetbrains/annotations/13.0/annotations-13.0.jar"]);
	await mkdir(project);await mkdir(join(project,"home"));await mkdir(repo);
	for(const [path,info] of Object.entries(files))
	{
		const f=join(seed,path),target=join(repo,path);
		assert.equal((await stat(f)).size,info.bytes);assert.equal(await archiveDigest(f),info.sha256);
		await mkdir(dirname(target),{recursive: true});await copyFile(f,target,constants.COPYFILE_FICLONE);
	}
	const app=jvmConsumerPom({name: coordinate,version: "1.0.0"});
	await writeFile(join(project,"pom.xml"),app,{flag: "wx"});await writeFile(join(project,"settings.xml"),mavenSettings,{flag: "wx"});
	const clean={PATH: "/unavailable",HOME: join(project,"home"),LC_ALL: "C",JAVA_TOOL_OPTIONS: "-XX:ActiveProcessorCount=1 -Xmx256m"};
	await jvmMaven(tools,project,[mavenGoals.install,"-Dfile="+join(handoff,"archives",jar),"-DpomFile="+join(handoff,"archives",pom)],clean);
	await jvmMaven(tools,project,[mavenGoals.resolve,"-Dmdep.outputFile=classpath.txt"],clean);
	const paths=(await readFile(join(project,"classpath.txt"),"utf8")).trim().split(delimiter).map(f=>relative(repo,f));
	assert.deepEqual(paths,[member,...dependencies.map(x=>x.mavenPath)]);
	const closure={};
	for(const [i,path] of paths.entries())
	{
		const file=join(repo,path),dest=join(deploy,path),digest=await archiveDigest(file);
		assert.equal(digest,i?dependencies[i-1].sha256:original.archiveSha256);closure[path]=digest;
		await mkdir(dirname(dest),{recursive: true});await copyFile(file,dest,constants.COPYFILE_EXCL);
	}
	const installedPom=await archiveDigest(join(dirname(join(repo,member)),pom));assert.equal(installedPom,original.pomSha256);
	return {direct: [coordinate+":1.0.0"],consumerPom: sha256(app),seedFiles: Object.keys(files).length,seed: sha256(canonicalJson(files)),installedPom,paths,closure};
}

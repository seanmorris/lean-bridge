/** @file Compile each original checked-ownership caller with only the classpath resolved from its released POM. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {javaCompilerOptions,jvmRun,kotlinCompilerOptions} from "../../tests/helpers/type-corpus-jvm-tools.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
import {recursiveJvmRuntimeImage,runRelocatedJvm} from "./repaired-jvm-recursive-installs.mjs";

/**
 * Compile the ownership client for one Maven profile.
 *
 * @param input - Inputs for the Maven client.
 * @param profile - Selected host and toolchain profile.
 * @param code - Downstream client source.
 * @param full - Select the full ownership contract instead of the compact fixture.
 * @param checks - Expected number of downstream checks.
 */
export function compileOwnedMavenClient(input,profile,code,full,checks)
{
	return compileResolvedMavenClient(input,profile,code,"owned-checked-record-"+(full?"":"result-only-")+profile+":"+checks+"\n",true);
}
/**
 * Compile a resolved Maven client and check its ownership behavior.
 *
 * @param options - Resolved Maven artifacts and deployment tools.
 * @param options.resolution - Resolved package dependencies.
 * @param options.deploy - Deployment for the client.
 * @param options.tools - Tools used to compile or run the client.
 * @param profile - Selected host and toolchain profile.
 * @param code - Downstream client source.
 * @param expected - Expected release or application observations.
 * @param explicitClose - Exercise explicit resource cleanup.
 * @param originalSubtypeVarargs - Preserve the original Subtype variable argument calls.
 */
export async function compileResolvedMavenClient({resolution,deploy,tools},profile,code,expected,explicitClose=false,originalSubtypeVarargs=false)
{
	assert.ok(["java","kotlin"].includes(profile));assert.ok(expected.endsWith("\n"));
	const scratch=await mkdtemp(join(tmpdir(),"lb-stock-owned-jvm-")),java=profile==="java";
	try
	{
		const src=join(scratch,"src"),release=join(scratch,"release"),app=join(release,"installed"),classes=join(app,"classes");
		for(const d of [src,classes,join(app,"dependencies")])await mkdir(d,{recursive: true});
		for(const [i,p] of resolution.paths.entries())await copyFile(join(deploy,p),i?join(app,"dependencies",basename(p)):join(app,"package.jar"),constants.COPYFILE_EXCL);
		const cp=resolution.paths.map(p=>join(deploy,p)).join(":"),clean={PATH: "/unavailable",HOME: src,LC_ALL: "C.UTF-8"},name="Consumer."+(java?"java":"kt");
		await writeFile(join(src,name),code,{flag: "wx"});
		assert.equal((await jvmRun(tools.javac,["-version"],src,clean)).stdout.trim(),"javac 22.0.2");
		// The full caller explicitly closes a try-with-resources handle twice to verify idempotence.
		// Keep all other lint categories fatal without rewriting that original ownership test.
		// Only the two pinned spellings of the original Subtype fixture return their own generic varargs array.
		if(originalSubtypeVarargs)assert.ok(java&&!explicitClose&&["7bf6e5ff3fa29dd3ba99ab24de8462b64505725714cf1be9eb02e975a4b86139","0142d969b62e390115782edbcb3fcd6a2c081f7537ea56635bf572dbc744f4a8"].includes(sha256(code)));
		if(java)await jvmRun(tools.javac,["-J-XX:ActiveProcessorCount=1",...javaCompilerOptions,...(explicitClose?["-Xlint:-try"]:[]),...(originalSubtypeVarargs?["-Xlint:-varargs"]:[]),"-classpath",cp,"-d",classes,name],src,clean);
		else
		{
			const home=dirname(dirname(await realpath(process.env.LEAN_BRIDGE_KOTLINC))),launch=["-XX:ActiveProcessorCount=1","-Xmx512m","-classpath",join(home,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler","-kotlin-home",home];
			assert.match((await jvmRun(tools.java,[...launch,"-version"],src,clean)).stderr,/kotlinc-jvm 2\.2\.0 /u);
			await jvmRun(tools.java,[...launch,...kotlinCompilerOptions,"-jdk-home",tools.jdk,"-classpath",cp,"-d",classes,name],src,clean);
		}
		await jvmRun(tools.jlink,["-J-XX:ActiveProcessorCount=1","--module-path",join(tools.jdk,"jmods"),"--add-modules","java.base","--no-header-files","--no-man-pages","--output",join(release,"runtime")],src,clean);
		await rm(src,{recursive: true});
		const output=await runRelocatedJvm(release,scratch,[java?"Consumer":"ConsumerKt"]);
		assert.equal(output,expected+expected);
		return {source: sha256(code),resolution,image: recursiveJvmRuntimeImage,installed: output.slice(0,expected.length),relocated: output.slice(expected.length)};
	}finally
	{await rm(scratch,{recursive: true});}
}
/**
 * Validate the installed ownership applications against the Maven receipt.
 *
 * @param raw - Bytes of the retained receipt.
 * @param r - Installation evidence for the selected release.
 * @param repair - Select the repaired product instead of the original control.
 */
export function checkOwnedMavenInstalls(raw,r,repair)
{
	const parent=JSON.parse(raw);assert.deepEqual([r.scope,r.candidate,r.parent],[(repair?"repaired":"historical")+"-stock-owned-maven",parent.candidate,sha256(raw)]);
	assert.deepEqual(r.installs.map(v=>v.route),["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"]);
	for(const [i,v] of r.installs.entries())
	{
		const row=parent.sites.rows[i],full=v.route.endsWith("-full"),name="owned-checked-records"+(full?"":"-result-only");
		assert.deepEqual([v.route,v.receipt,v.upload],[row.route,row.receipt,parent.hosted.uploads[v.route].id]);
		assert.deepEqual(Object.keys(v.clients).sort(),["java","kotlin"]);
		for(const profile of ["java","kotlin"])
		{
			const c=v.clients[profile],s=row.clients[profile],checks=full?(profile==="java"?181:177):4;
			assert.equal(s.checks,checks);assert.equal(c.source,s.caller);assert.equal(c.image,recursiveJvmRuntimeImage);
			checkRepairedMavenResolution(name,c.resolution,row.archives[0].sha256,row.archives[1].sha256);
			assert.equal(c.installed,"owned-checked-record-"+(full?"":"result-only-")+profile+":"+checks+"\n");assert.equal(c.relocated,c.installed);
		}
	}
}

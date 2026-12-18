/** @file A compiled caller needs a component-only Maven resolution and an independent relocated invocation. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackJvmLibraries} from "../scripts/lib/candidate-callback-maven-mirror.mjs";
import {checkNullMavenDeployment,checkNullMavenResolution} from "../scripts/lib/successor-managed-null-maven.mjs";
import {admittedMavenNullPositions,checkManagedNullParity,mavenNullReceiptDigest} from "../scripts/lib/successor-managed-null-maven-positions.mjs";

test("each callback client requires its own component as the sole direct Maven dependency",()=>{
	const jar="a".repeat(64),pom="b".repeat(64),seed="c6ab7a5e304bf7aa69323cb5efc8aacb64b3c2a99b631bf321bba3e153c49807";
	for(const [kind,id,consumerPom] of [["fin","reviewedcallbacks","1f592ff8763e9650b779df78a7601eb8344f947144c3926e92c25d3026029cc0"],["subtype","callbacksubtypes","077790f37861d8688081c7a766ca42e5f76115ea26a2aacdbcd318b3678e19de"]])
	{
		const member="org/leanbridge/"+id+"/1.0.0/"+id+"-1.0.0.jar",closure={[member]: jar,...callbackJvmLibraries};
		const resolved={direct: ["org.leanbridge:"+id+":1.0.0"],installedPom: pom,closure,paths: Object.keys(closure),consumerPom,seed,seedFiles: 460};
		checkNullMavenResolution(resolved,jar,pom,kind);
		for(const wrong of ["host-null",kind==="fin"?"subtype":"fin","constructor"])assert.throws(()=>checkNullMavenResolution(resolved,jar,pom,wrong));
		resolved.direct.push("org.jetbrains.kotlin:kotlin-stdlib:2.2.0");assert.throws(()=>checkNullMavenResolution(resolved,jar,pom,kind));
	}
});

test("the original JVM releases add twenty cases, bound to the hosted uploads and the NuGet runtime",()=>{
	const read=(name,digest)=>{
		const path="docs/evidence/successor-c601940/"+name+"-host-null-hosted.json";let raw;
		try
		{raw=readFileSync(new URL("../"+path,import.meta.url));}
		catch(e)
		{if(e.code!=="ENOENT")throw e;raw=execFileSync("git",["show","HEAD:"+path]);}
		assert.equal(sha256(raw),digest);return JSON.parse(raw);
	};
	const r=read("jvm",mavenNullReceiptDigest),net=read("dotnet","f660348311d020a8ef0740e28a4e556f49ae4126500f327f0f084c4e6defad92");
	const ids=admittedMavenNullPositions(r,net.rows);
	for(const profile of ["java","kotlin"])for(const route of ["ordinary-source","reviewed-ir"])
		assert.equal(ids.filter(id=>id.startsWith(profile+"/host-null/"+route+"/")).length,5);
	for(const alter of [
		v=>{v.hosted.uploads.ordinary=v.hosted.uploads.reviewed;}
		, v=>{v.rows[1].local.profiles.kotlin.relocated.boundary="not executed";}
		, v=>{v.rows[0].local.profiles.java.first.api=v.rows[0].archive;}
		, v=>{v.rows[1].stock.second=v.rows[0].stock.second;}
		, v=>{v.hosted.job++;}
		, v=>{v.log=v.verifier;}
	]){const bad=structuredClone(r);alter(bad);assert.throws(()=>admittedMavenNullPositions(bad,net.rows));}
	const wrong=structuredClone(net.rows);delete wrong[1].embedded.runtime[Object.keys(wrong[1].embedded.runtime)[0]];
	assert.throws(()=>admittedMavenNullPositions(r,wrong));
});

test("two language facades cannot substitute a supplied JAR, manual stdlib, missing bounds or unmoved classpath",()=>{
	const bytes=p=>readFileSync(new URL("../tests/fixtures/"+p,import.meta.url)),jar="a".repeat(64),pom="b".repeat(64);
	const own="org/leanbridge/host-null-demo/1.0.0/host-null-demo-1.0.0.jar",closure={[own]: jar,...callbackJvmLibraries};
	const resolved={direct: ["org.leanbridge:host-null-demo:1.0.0"],installedPom: pom,paths: Object.keys(closure),closure,seedFiles: 460,seed: "c6ab7a5e304bf7aa69323cb5efc8aacb64b3c2a99b631bf321bba3e153c49807",consumerPom: "d40bbf440828e16d945cd2fe3d645527d11ea2da2fd1bc247fafa58d1c14e482"};
	const callers={},profiles={},apis={"org/leanbridge/host_null_demo/Api.class": jar,"org/leanbridge/host_null_demo/kotlin/Api.class": pom};
	for(const p of ["java","kotlin"])
	{
		const ext=p==="java"?"java":"kt",main=p==="java"?"Consumer.class":"ConsumerKt.class";
		const caller=sha256(bytes("host-null-consumers/"+p+"."+ext));callers[p]=caller;
		const probe=sha256(bytes("candidate-jvm-null/Bounds."+ext)),classes={[main]: caller,"Bounds.class": probe};
		const deployed=sha256(canonicalJson({...closure,["classes/"+main]: caller,"classes/Bounds.class": probe}));
		const first={stdout: "host-null-"+p+":22\n",boundary: "host-null-"+p+":2-bounds:2-refusals:recovered\n",api: p==="java"?jar:pom};
		profiles[p]={resolved: structuredClone(resolved),caller,probe,classes,deployed,first,relocated: structuredClone(first)};
	}
	const r={archive: jar,pom,versions: {java: jar,javac: "javac 22.0.2",maven: pom,kotlin: pom},profiles};
	checkNullMavenDeployment(r,jar,pom,callers,apis);
	for(const edit of [
		v=>v.resolved.direct.push("org.jetbrains.kotlin:kotlin-stdlib:2.2.0")
		, v=>v.resolved.paths.pop()
		, v=>{v.resolved.closure[own]=pom;}
		, v=>{v.resolved.installedPom=jar;}
		, v=>{delete v.classes["Bounds.class"];}
		, v=>{v.relocated.boundary="skipped";}
		, v=>{v.first.api=jar;v.relocated.api=jar;}
		, v=>{v.probe=jar;}
	]) {
		const bad=structuredClone(r);edit(bad.profiles.kotlin);assert.throws(()=>checkNullMavenDeployment(bad,jar,pom,callers,apis));
	}
});

test("cross-language nullable parity checks the native library bytes and Lean inputs on each route",()=>{
	const path="docs/evidence/candidate-226b7fe8/managed-host-null.json";let raw;
	try
{raw=readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
{if(error.code!=="ENOENT")throw error;raw=execFileSync("git",["show","HEAD:"+path]);}
	assert.equal(sha256(raw),"cfcfd69f44e7d7280021813764babd220f39477524d99ce71ba43e5341fe0036");
	const {jvm,dotnet}=JSON.parse(raw).groups;checkManagedNullParity(jvm.rows,dotnet.rows);
	for(const edit of [
		row=>{row.embedded.runtime[Object.keys(row.embedded.runtime)[0]]="a".repeat(64);}
		, row=>{row.embedded.runtime["another/libleanshared.so"]="b".repeat(64);}
		, row=>{delete row.inputs["tests/fixtures/onboarding/host-null/HostNullDemo.lean"];}
		, row=>{row.embedded.review=null;}
		, row=>{row.runtimeIdentity="a".repeat(64);}
	]){
		const altered=structuredClone(jvm.rows);edit(altered[1]);assert.throws(()=>checkManagedNullParity(altered,dotnet.rows));
	}
});

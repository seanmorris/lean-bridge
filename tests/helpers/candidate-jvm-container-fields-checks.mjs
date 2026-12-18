/** @file The source, actual public call and embedded field type must all agree. */
import assert from "node:assert/strict";
import test from "node:test";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
import {cVariantReviewedIr} from "./c-variant-fixture.mjs";
import {packetPrograms,jvmPacketMembers} from "../../scripts/lib/candidate-jvm-container-fields.mjs";
import {packetRuntimeClosure} from "../../scripts/lib/candidate-jvm-packet-replay.mjs";
import {lockedMavenRecord,readMavenLock} from "../../scripts/lib/candidate-jvm-maven-prerequisites.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {checkJvmPacketCaller} from "../../scripts/lib/candidate-jvm-packet-cells.mjs";

for(const host of ["java","kotlin"])for(const fixture of ["aliases","variants"])
{
	const alias=fixture==="aliases",ir=(alias?nativeAliasReviewedIr:cVariantReviewedIr)(),p=packetPrograms(fixture,host);
	test(host+" "+fixture+" compares the members on a real round trip",()=>{
		assert.deepEqual(jvmPacketMembers(fixture,host,ir,p).map(x=>[x.shape,x.member]),alias?[["alias","count"]]:[["variant","current"],["list","events"]]);
	});
	test(host+" "+fixture+" cannot earn field credit with the wrong public API, runtime or observations",async()=>{
		const {files}=lockedMavenRecord(await readMavenLock());
		const closure=Object.fromEntries(Object.entries(files).filter(([n])=>/\/(?:annotations-13\.0|kotlin-stdlib-2\.2\.0)\.jar$/u.test(n)).map(([n,v])=>["dependencies/"+n.split("/").at(-1),v]));
		const c={
			fields: jvmPacketMembers(fixture,host,ir,p)
			, source: sha256(p.source)
			, signatures: sha256(p.signatures)
			, metadata: p.metadata?sha256(p.metadata):null
			, modules: ["java.base@22.0.2"]
			, closure
			, launches: 2
			, rejections: alias?12:10
			, calls: alias?null:4001
			, checks: alias?3001:100001
			, classes: Object.fromEntries((alias?["Api","Packet"]:["Api","NestedPacket","Packet","SignalData","SignalIdle"]).map(k=>[k,sha256(k)]))};
		assert.deepEqual(checkJvmPacketCaller(fixture,host,c),c.fields);
		for(const change of [
			x=>{x.source=sha256("unrelated");}
			, x=>{x.fields[0].member="other";}
			, x=>{delete x.classes.Packet;}

			, x=>{x.metadata=x.metadata?null:sha256("unexpected");}
			, x=>{delete x.closure["dependencies/annotations-13.0.jar"];}
			, x=>{x.modules.push("jdk.compiler@22.0.2");}
			, x=>{x.launches=1;}
			, x=>{x.checks=1;}
			, x=>{x.rejections=0;}
			, ...alias?[]:[x=>{x.calls=0;}]]) {
			const wrong=structuredClone(c);change(wrong);assert.throws(()=>checkJvmPacketCaller(fixture,host,wrong));
			}
	});
	test(host+" "+fixture+" rejects a changed public call and a flattened field",()=>{
		const call=alias?"Api.changePacket(packet)":"Api.echoNested(nested)";
		assert.throws(()=>jvmPacketMembers(fixture,host,ir,{...p,source: p.source.replaceAll(call,"unrelated()")}));
		const wrong=structuredClone(ir);
		const member=wrong.types.find(t=>t.name==="Packet").fields.find(f=>f.name===(alias?"count":"events"));
		member.type=alias?{kind: "primitive",name: "uint32"}:{...member.type,constructor: "array"};
		assert.throws(()=>jvmPacketMembers(fixture,host,wrong,p));
	});
	if(host==="kotlin")test(fixture+" Kotlin credit requires the Kotlin projection, not just Java interop",()=>{
		const key=alias?"metadata":"source",term=alias?"metadataVerify(copied.count == 42L)":"current.count == 7L";
		assert.throws(()=>jvmPacketMembers(fixture,host,ir,{...p,[key]: p[key].replace(term,"true")}));
	});
}

test("Maven replay binds the resolved dependency to the exact compiler-free deployment",()=>{
	const p="org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar",target="dependencies/kotlin-stdlib-2.2.0.jar";
	const dep={bytes: 71,sha256: "f".repeat(64)},pkg={bytes: 82,sha256: "a".repeat(64)};
	const j={
		dependencies: {files: {[p]: dep}}
		, resolvedDependencies: [{mavenPath: p,sha256: dep.sha256}]
		, runtimeFiles: {"bin/java": {bytes: 7}}
		, deployment: {"classes/Consumer.class": {bytes: 4},"package.jar": pkg,[target]: dep}};
	assert.deepEqual(packetRuntimeClosure(j,pkg),{[target]: dep});
	for(const change of [x=>{x.deployment[target].sha256="b".repeat(64);},x=>{x.deployment["private/extra.jar"]=pkg;},x=>{x.runtimeFiles["bin/javac"]={bytes: 1};},x=>{delete x.deployment["classes/Consumer.class"];},x=>{x.deployment["package.jar"]=dep;}])
{
		const bad=structuredClone(j);change(bad);assert.throws(()=>packetRuntimeClosure(bad,pkg));
}
});

test("the Maven prerequisite lock matches all four independent donor records; no component is cached",async()=>{
	const lock=await readMavenLock(),record=lockedMavenRecord(lock);
	assert.equal(Object.values(record.files).reduce((n,f)=>n+f.bytes,0),20055194);
	assert.ok(Object.keys(record.files).every(p=>!p.startsWith("org/leanbridge/")));
	assert.throws(()=>lockedMavenRecord(lock.replace("com/","org/leanbridge/")));
	assert.throws(()=>lockedMavenRecord(lock.slice(lock.indexOf("\n")+1)));
	assert.throws(()=>lockedMavenRecord(lock.replace(/^[a-f\d]{64}/u,"0".repeat(64))));
});

/** @file Match JVM field observations to both Maven artifacts, including the generated API and JNI library. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {hostFieldContract} from "./candidate-host-record-inputs.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";

export const componentPath="org/leanbridge/workshop/1.0.0/workshop-1.0.0";
export const jvmFieldsTitle="installed Maven records keep the original Java and Kotlin application objects";
/**
 * Compare the deployed JVM field client with its package.
 *
 * @param pack - Published package and its verified metadata.
 * @param i - Recorded downstream installation.
 */
export function checkJvmFieldInstall(pack,i)
{
	assert.deepEqual(i.closure,{[componentPath+".jar"]: pack.jar,...callbackJvmLibraries});assert.equal(i.resolvedPom,pack.pom);
	assert.deepEqual(i.rejections,["WrongMeter.java","WrongMeter.kt"]);assert.deepEqual([i.sourceFree,i.offline,i.secondMove,i.compilerFree],[true,true,true,true]);
	for(const name of ["Installed.class","InstalledKt.class"])assert.match(i.classes[name],/^[a-f0-9]{64}$/u);
	for(const [file,d] of Object.entries(i.classes))
	{assert.ok(file.endsWith(".class")||file.startsWith("META-INF/")&&file.endsWith(".kotlin_module"));assert.match(d,/^[a-f0-9]{64}$/u);}
	assert.deepEqual(i.observations,{Installed: "Java: original meters, copied arrays, checked Nat, partial-result cleanup, retained closure and final release"
		, InstalledKt: "Kotlin: original meters, property copies, wide Nat, retained choose and independent disposal"});
}
/**
 * Verify the field caller and libraries in the JVM handoff.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function checkJvmFieldArchive(handoff,route,inputs)
{
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual([receipt.packages.length,receipt.profiles.length,receipt.source.treeSha256],[1,1,inputs.history.default[route].tree]);
	const [p]=receipt.packages,[profile]=receipt.profiles;
	assert.deepEqual([p.name,p.version,p.profile,p.ecosystem,p.target,p.role,p.requires,p.runtimeDelivery],["org.leanbridge:workshop","1.0.0","native-jvm-io-v1","maven","maven","component",[],"embedded"]);
	assert.deepEqual(p.artifacts.map(a=>a.path),["archives/workshop-1.0.0.jar","archives/workshop-1.0.0.pom"]);
	const [jar,pom]=p.artifacts,entries=readClosedPackageZip(await readFile(join(handoff,jar.path))),prefix="META-INF/lean-bridge/";
	const get=k=>{assert.ok(entries.has(k),k);return entries.get(k);};
	const manifest=prefix+"package-receipt.json",m=JSON.parse(get(manifest));
	assert.deepEqual([...entries.keys()].sort(),[...Object.keys(m.files),manifest].sort());
	for(const [k,d] of Object.entries(m.files))
	{const b=get(k);assert.deepEqual(d,{bytes: b.length,sha256: sha256(b)},k);}
	const binding=get(prefix+"binding-ir.json"),ir=JSON.parse(binding),sites=hostFieldContract(ir,"jvm"),e=JSON.parse(get(prefix+"elaboration.json"));
	assert.deepEqual([m.kind,m.profile,m.name,m.version,m.bindingIrSha256,m.runtimeIdentity,m.glibcMinimumVersion],["lean-bridge-jvm-host-package",p.profile,p.name,p.version,hostPublicHash(ir),p.runtimeIdentity,"2.38"]);
	assert.deepEqual([profile.id,profile.runtimeIdentity,profile.bindingIrSha256],[p.profile,m.runtimeIdentity,m.bindingIrSha256]);
	assert.equal(sha256(get(prefix+"runtime.json")),m.runtimeIdentity);
	assert.equal(e.sourceTreeSha256,receipt.source.treeSha256);assert.equal(e.reviewedSourceSha256,route==="reviewed"?inputs.reviewedInput:null);if(route==="reviewed")assert.equal(sha256(binding),inputs.reviewedInput);
	const pomBytes=await readFile(join(handoff,pom.path));assert.deepEqual(get("META-INF/maven/org.leanbridge/workshop/pom.xml"),pomBytes);
	assert.ok(pomBytes.includes("<artifactId>kotlin-stdlib</artifactId><version>2.2.0</version>"));
	const classes={};for(const [h,s] of [["java","Api.class"],["kotlin","kotlin/Api.class"]])
	{const b=get(m.namespace.replaceAll(".","/")+"/"+s);assert.equal(b.readUInt32BE(0),0xcafebabe);classes[h]=sha256(b);}
	for(const [n,d] of Object.entries(m.libraries))
	{const b=get(prefix+"native/linux-x64/"+n);assert.equal(b.readUInt32BE(0),0x7f454c46);assert.equal(sha256(b),d);}
	const jni=get(prefix+"jni/"+m.jni.library);assert.equal(jni.readUInt32BE(0),0x7f454c46);assert.equal(sha256(jni),m.jni.sha256);
	return {
		receipt: result.receiptSha256
		, tree: receipt.source.treeSha256
		, jar: jar.sha256
		, pom: pom.sha256
		, artifacts: p.artifacts
		, binding: m.bindingIrSha256
		, publicIr: sha256(binding)
		, manifest: sha256(get(manifest))
		, members: sha256(canonicalJson([...entries.keys()].sort()))
		, runtime: m.runtimeIdentity
		, component: m.componentIdentity
		, libraries: m.libraries,jni: m.jni,classes,sites};
}

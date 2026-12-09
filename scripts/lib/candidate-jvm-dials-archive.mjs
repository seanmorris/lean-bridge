/** Verify the actual Maven JAR's two public APIs, Kotlin metadata, POM and embedded native implementation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {validateKotlinCompilation} from "../../src/build/compile-jvm-sources.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {jvmDialsPackage,checkJvmDialsRuns} from "./candidate-jvm-immediate-install.mjs";
export const jvmDialsProducer={verifier:"db36db1c9bde6acd3ae2546d23c465cb32972647",run:48369584487,job:148537809517};
export function checkJvmDialsTicket(ir){
	const open=ir.declarations.find(d=>d.source.declaration==="TicketPulls.tickets"),step=ir.errors.find(e=>e.id==="error:Step.TicketPulls.tickets");
	const id="lean:TicketPulls.Ticket",type=ir.types.find(t=>t.id===id);
	assert.deepEqual([type?.kind,type?.representation,type?.source.declaration,open?.result.type.kind,open?.result.type.id,open?.result.ownership],
		["resource","identity","TicketPulls.Ticket","named",id,"lease"]);
	const stamp=type.source.extensions["lean-bridge.dev/resource-identity"];assert.match(stamp,/^[a-f0-9]{64}$/u);
	assert.equal(type.resource.kindId,"resource:TicketPulls.Ticket/"+stamp);
	assert.ok(open.failure.errors.includes(step.id));assert.deepEqual(step.payload,open.result.type);
}
export async function readJvmDialsJar(dir,receipt,ir,ev){
	const p=jvmDialsPackage(receipt.packages),bytes={};
	for(const a of p.artifacts){
		const b=await readFile(join(dir,a.path));assert.deepEqual([b.length,sha256(b)],[a.bytes,a.sha256]);bytes[a.path.split(".").at(-1)]=b;
	}
	const entries=readClosedPackageZip(bytes.jar),prefix="META-INF/lean-bridge/",inner=prefix+"package-receipt.json";
	const get=n=>{assert.ok(entries.has(n),n);return entries.get(n);};
	const json=n=>{const b=get(n),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
	const m=json(inner),digest=hashBindingIr(ir);
	assert.deepEqual([receipt.component,receipt.source.treeSha256,receipt.profiles],[ir.component,ev.sourceTreeSha256,[{id:p.profile,bindingIrSha256:digest,runtimeIdentity:p.runtimeIdentity}]]);
	assert.deepEqual([m.schemaVersion,m.kind,m.component,m.name,m.version,m.namespace,m.profile,m.bindingIrSha256,m.runtimeIdentity],
		[1,"lean-bridge-jvm-io-package",ir.component,p.name,p.version,"org.leanbridge.dials",p.profile,digest,p.runtimeIdentity]);
	assert.deepEqual([...entries.keys()].sort(),[...Object.keys(m.files),inner].sort());
	for(const [n,expected] of Object.entries(m.files)){const b=get(n);assert.deepEqual(expected,{bytes:b.length,sha256:sha256(b)},n);}
	assert.deepEqual(json(prefix+"binding-ir.json"),ir);assert.deepEqual(json(prefix+"elaboration.json"),ev);
	checkJvmDialsTicket(ir);
	assert.deepEqual(get("META-INF/maven/org.example/dials/pom.xml"),bytes.pom);
	const deps=bytes.pom.toString().match(/<dependencies>(.*?)<\/dependencies>/su);
	assert.equal(deps?.[1],"<dependency><groupId>org.jetbrains.kotlin</groupId><artifactId>kotlin-stdlib</artifactId><version>2.2.0</version></dependency>");
	const sdk=json(prefix+"compilers.json");assert.equal(sdk.compiler,"javac 22.0.2");validateKotlinCompilation(sdk.kotlin,m.namespace);
	const module=get("META-INF/"+sdk.kotlin.module+".kotlin_module");assert.ok(module.length>0);
	const facades={};for(const n of ["Api","LeanCursor","kotlin/Api","kotlin/LeanSequence"]){
		const b=get("org/leanbridge/dials/"+n+".class");assert.deepEqual([b.readUInt32BE(0),b.readUInt16BE(6)],[0xcafebabe,66]);facades[n]=sha256(b);
	}
	assert.ok(![...entries.keys()].some(n=>/TaskReactor|TaskPort|Delivery\.class$/u.test(n)));
	const runtime=json(prefix+"runtime.json"),native=prefix+"native/linux-x64/";
	assert.deepEqual([...entries.keys()].filter(n=>n.startsWith(native)).sort(),Object.keys(m.libraries).map(n=>native+n).sort());assert.ok(Object.keys(m.libraries).length>=3);
	for(const [name,h] of Object.entries(m.libraries)){
		const b=get(native+name);assert.equal(sha256(b),h);assert.deepEqual([...b.subarray(0,6)],[127,69,76,70,2,1]);
		assert.deepEqual([b.readUInt16LE(16),b.readUInt16LE(18)],[3,62]);
	}
	for(const n of ["libleanshared.so","liblean_bridge_native.so"])assert.equal(m.libraries[n],runtime.files["lib/"+n].sha256);
	return {package:p,inner:sha256(get(inner)),facades,javac:sdk.compiler,kotlin:sdk.kotlin.version};
}
export function checkJvmDialsInstall(i,archive,inputs){
	const {package:p,inner,facades,javac,kotlin}=archive,jar=p.artifacts.find(a=>a.path.endsWith(".jar"));
	const resolved={...callbackJvmLibraries,"org/example/dials/1.0.0/dials-1.0.0.jar":jar.sha256};
	checkJvmDialsRuns(i.observations,inputs);
	assert.deepEqual(i,{resolved,facades,inner,javac,kotlin,applicationPom:"542665dc36fa9fd0333df4ad32ce94fc925c64c27565a3dc1aa6675fcaecadbc",observations:i.observations});
}

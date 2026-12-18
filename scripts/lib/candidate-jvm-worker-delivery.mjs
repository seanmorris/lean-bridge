/** @file The worker handoffs predate this consumer. Use the independently recorded public IR, not related JVM probes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workerSeed} from "./candidate-jvm-worker-replay.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
export const workerDonor="a53d19dc8906f01b5b97b33e49410dcff267a54c13ac74b6bdc5e6a3de2b9567",workerReview="f70443c3e441061b598d3f5c41b1c202621298c31bf5eee347f1044151bcc9c9";
export const programs={
	Installed: {file: "Installed.java",source: "candidate",message: "Java: installed class workers, backpressure, exceptions and shutdown"}
	, InstalledKtClientKt: {file: "InstalledKtClient.kt",source: "candidate",message: "Kotlin: installed suspend, Flow and cancellation across bindings"}
	, DeliveryJava: {file: "DeliveryJava.java",source: "verifier",message: "Java: ordered IO; typed EIO and payload; rejected, recovered and poisoned tasks; cancelled once after late completion"}
	, DeliveryKotlinKt: {file: "DeliveryKotlin.kt",source: "verifier",message: "Kotlin: ordered IO; typed EIO and payload; rejected, recovered and poisoned tasks; cancelled once after late completion"}
};
/**
 * Locate JVM worker delivery sites in the binding IR.
 *
 * @param ir - Public binding IR for this author route.
 */
export function workerDeliverySites(ir)
{
	const shape=(n,mode,effect,errors)=>{
		const matches=ir.declarations.filter(d=>d.source.declaration===n);assert.equal(matches.length,1);const d=matches[0];
		assert.deepEqual([d.source.producer,d.resultMode,d.source.extensions["lean-lang.org/effect"],d.source.extensions["lean-lang.org/delivery"]??null,d.failure],
			["lean",mode,effect,mode==="promise"?"Task":null,{mode: errors.length?"declared":"none",errors,unexpected: "poison-runtime"}]);return d;
	};
	const io=["error:IO.Error","error:JvmHostException"],task=["error:TaskIO.Error","error:JvmCallbackException"];
	shape("Workshop.read","value","IO",io);shape("Workshop.update","value","IO",io);
	shape("Workshop.mapped","value","EIO",["error:EIO.Workshop.mapped"]);
	const refuse=shape("Jobs.refuse","promise","EIO",["error:EIO.Jobs.refuse"]),outcome=shape("Jobs.outcome","promise","pure",[]),box={kind: "named",id: "host:meter.Box"},uint={kind: "primitive",name: "uint32"};
	assert.deepEqual(refuse.source.extensions["lean-bridge.dev/error-payload-site"],{type: box,ownership: "lease",lifetime: {scope: "explicit",anchor: null}});
	assert.deepEqual(outcome.result.type,{kind: "apply",constructor: "result",arguments: [uint,box]});
	for(const [id,payload] of [["error:EIO.Workshop.mapped",{kind: "primitive",name: "string"}],["error:EIO.Jobs.refuse",box]])assert.deepEqual(ir.errors.filter(e=>e.id===id).map(e=>e.payload),[payload]);
	for(const n of ["relay","recover"])assert.equal(shape("Jobs."+n,"promise","BaseIO",task).source.extensions["lean-bridge.dev/task-failure"],"IO.Error");
	shape("Jobs.echo","promise","pure",[]);assert.deepEqual(shape("Jobs.scalar","promise","pure",[]).result.type,uint);
	return {publicIr: sha256(canonicalJson(ir)),io: ["Workshop.read","Workshop.update"],eio: ["Workshop.mapped","Jobs.refuse"],task: ["Jobs.echo","Jobs.outcome","Jobs.recover","Jobs.relay","Jobs.scalar"]};
}
/**
 * Select the installed worker classpath for this author route.
 *
 * @param packs - Published packages for the application and its peer.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function installedWorkerClasspath(packs,route)
{
	const closure={...callbackJvmLibraries,...workerSeed},poms={};
	for(const r of [route,"peer"])
	{const p=packs[r],artifact=p.name.split(":")[1],stem="org/leanbridge/"+artifact+"/1.0.0/"+artifact+"-1.0.0";closure[stem+".jar"]=p.artifacts[0].sha256;poms[stem+".pom"]=p.artifacts[1].sha256;}
	return {closure,poms};
}
/**
 * Read the worker project and delivery caller identities.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param verifier - Revision of the independent verifier.
 * @param donor - Original worker build records.
 */
export async function workerDeliverySources(checkout,verifier,donor)
{
	const sources={};
	const historical=execFileSync("git",["show",donor.candidate+":docs/evidence/jvm-worker-packages-20261124.md"],{cwd: checkout,encoding: "utf8"});
	assert.ok(historical.includes("Its review-source SHA-256 was\n`"+workerReview+"`"));
	for(const {source,file} of Object.values(programs))
	{
		const p=join(source==="candidate"?checkout:verifier,"tests/fixtures",source==="candidate"?"jvm-host-workers":"candidate-jvm-worker-delivery",file);
		sources[file]=sha256(await readFile(p));if(source==="candidate")assert.equal(sources[file],donor.sources[file]);
	}return sources;
}
/**
 * Reconstruct every selected JAR/POM and every public application launch, not only a success count.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param pass - First or second isolated build.
 * @param packs - Published packages for the application and its peer.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkWorkerDeliveryTrial(t,pass,packs,route)
{
	assert.equal(t.pass,pass);const {closure,poms,compiled,outputs}=t.semantic;
	assert.deepEqual({closure,poms},installedWorkerClasspath(packs,route));
	for(const f of Object.keys(programs))assert.match(compiled[f+".class"],/^[0-9a-f]{64}$/u);
	for(const [k,v] of Object.entries(compiled))
	{
		assert.ok(/^([A-Za-z0-9_$]+\.class|META-INF\/[\w.-]+\.kotlin_module)$/u.test(k));assert.match(v,/^[0-9a-f]{64}$/u);
	}
	const expected=[];
	for(const mode of ["installed","relocated"])for(const [main,{source,message: out}] of Object.entries(programs))for(const order of source==="candidate"?["ordinary-first","peer-first"]:["ordinary-first"])expected.push({mode,main,order,out});
	assert.deepEqual(outputs,expected);return sha256(canonicalJson(t.semantic));
}

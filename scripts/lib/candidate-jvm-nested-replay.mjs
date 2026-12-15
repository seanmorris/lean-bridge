/** @file Replay a hosted nested-record Maven selection without needing the original runner's JDK paths. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { nativeArtifactPaths } from "../../src/build/native-artifacts.mjs";
import { verifyPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { nestedFinField } from "./candidate-nested-fin-field.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Match a finite-field rejection and recovery to the actual public Packet class.
 *
 * @param ir - Original shipped binding IR.
 * @param host - Java or Kotlin.
 * @param mode - Full or result-only API.
 * @param api - Public javap listing from the delivered class.
 * @param source - Compiled caller.
 */
export function jvmNestedWitness(ir,host,mode,api,source)
{
	const java=host==="java";assert.ok((java || host==="kotlin") && ["full","result-only"].includes(mode));
	const cls="org.leanbridge.nestedcheckedrecords."+(java ? "" : "kotlin.")+"Packet";
	const ctor="public "+cls+"(java.math.BigInteger, java.math.BigInteger);";
	assert.deepEqual(api.split(/\r?\n/u).map(l=>l.trim()).filter(l=>l.startsWith("public "+cls+"(")),[ctor]);assert.doesNotMatch(api,/\blinked\b/iu);
	const packet=ir.types.find(t=>t.id==="lean:NestedCheckedRecords.Packet");
	assert.deepEqual(packet.fields.map(f=>f.name),["digit","word"]);assert.deepEqual(packet.source.extensions["lean-lang.org/erased-proofs"].fields,["linked"]);
	assert.ok(source.includes("Api.produceOption(") && source.includes("result projection recovers after host rejection"));
	if(mode==="result-only")
	{assert.ok(!source.includes("Api::first"));return ["checked-record/result"];}
	nestedFinField(ir);assert.deepEqual(ir.types.find(t=>t.id==="lean:NestedCheckedRecords.Holder").fields.find(f=>f.name==="packet").type,{kind: "named",id: packet.id});
	for(const term of ["Api::first","Api::inHolder","enclosing record field","proof-free packet result","Api::echoArray",'fin(PREFIX + "0.packet.digit")',"round % 10","Api.first(","recover("]) assert.ok(source.includes(term),term);
	return ["checked-record/parameter","checked-record/result","checked-record/field","fin/field","proof/field"];
}

/**
 * The hosted checker measured the tool executables. Bind its hashed result
 * to the log; independently recheck archive bytes, observations and closed inventory.
 *
 * @param root - Extracted original.
 * @param suite - Selected producer step.
 * @param events - Authenticated hosted job log.
 * @param cwd - Exact release candidate.
 * @param product - Immutable product revision that supplied this package set.
 */
export async function replayJvmNested(root,suite,events,cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	const [,route,mode]=/^jvm-nested-(ordinary|reviewed)-(full|result-only)$/u.exec(suite),base=join(root,"records",route,mode);
	const read=async p=>{
		assert.match(p,/^[A-Za-z0-9_.$/[\]-]+$/u);assert.ok(p.split("/").every(k=>k && k!=="." && k!==".."));
		const f=join(base,p);assert.equal(await realpath(f),f);return readFile(f);
	};
	const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers/nested-checked-record-jvm-"+n+".mjs")));
	const {checkNestedCheckedRecordJvmCiRecords}=await helper("ci-report"),{inspectNestedCheckedRecordJvmCiHandoff}=await helper("ci-handoff");
	const tap=await readFile(join(root,"run.tap"),"utf8"),bytes=await readFile(join(root,"verification.json")),verified=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(verified));const tail="/nested-fields/"+route+"-"+mode+"/verification.json";
	assert.equal(events.filter(e=>e.startsWith(sha256(bytes)+"  /") && e.endsWith(tail)).length,1);
	await verifyPackageSetReceipt({receiptPath: join(base,"handoff/package-set-receipt.json")});
	const original=await inspectNestedCheckedRecordJvmCiHandoff(read,{floor: "2.38",mode}),tools=verified.tools;
	const options={route,mode,producer: product,directory: base,tap: join(root,"run.tap"),glibc: "2.38",java: tools.java.command,javac: tools.javac.command,kotlinc: tools.kotlinc.command};
	const facts=await checkNestedCheckedRecordJvmCiRecords(options,{tap,read: original.read,tools,runtime: {platform: "linux",arch: "x64",glibc: "2.39"},archiveSha256: original.archiveSha256});
	assert.deepEqual(facts,verified);assert.deepEqual(await nativeArtifactPaths(base),[...facts.records.filter(p=>!p.startsWith("package/")),original.archivePath].sort());
	const model=JSON.parse(await read("build-0/model.json")),report=JSON.parse(await read("report.json")),build=report.builds[0],callers={};
	assert.deepEqual(report.builds,[build,build]);
	for(const c of report.consumers)
	{
		const h=c.profile,name="org.leanbridge.nestedcheckedrecords."+(h==="java" ? "" : "kotlin.")+"Packet";
		const api=execFileSync("javap",["-public","-classpath",join(base,original.archivePath),name],{encoding: "utf8"});
		const source=await read("consumer."+(h==="java" ? "java" : "kt")),positions=jvmNestedWitness(model.bindingIr,h,mode,api,source.toString());
		callers[h]={source: sha256(source),api: sha256(api),classpath: sha256(canonicalJson(c.context.files)),counts: c.observations[2].counts,positions};
	}
	const counts=Object.fromEntries(["executions","checks","rejections","hostRejections","recoveries","snapshots"].map(k=>[k,facts[k]]));
	return {test: sha256(await readFile(join(cwd,"tests/helpers/nested-checked-record-jvm-installed-tests.mjs"))),report: facts.reportSha256,tap: sha256(tap),verification: sha256(bytes),tools: sha256(canonicalJson(tools)),route,mode,build,runtime: report.receipt.packages[0].runtimeIdentity,counts,callers};
}

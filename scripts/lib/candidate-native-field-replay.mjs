/** @file Recover installed record evidence from original archives and independently validate hosted comparison bytes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readOwnedPerlCallbackVariantTar as unpack } from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { checkNativeCollectionBuild } from "./candidate-native-collection.mjs";
import { nestedFinField } from "./candidate-nested-fin-field.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { nativeFieldOrigin } from "./candidate-native-field-origin.mjs";

/**
 * Compare both author builds and verify every file of each of the four original packages.
 *
 * @param root - Authenticated extracted original.
 * @param events - Actual lines from the producer job log.
 * @param git - Reader at the exact release candidate.
 */
export async function replayNativeCollections(root,events,git)
{
	const suite="native-collections",file=f=>readFile(join(root,f)),raw=await file("comparison.json"),originals={};
	const rows=await checkNativeCollectionBuild(join(root,"first"),suite);
	assert.deepEqual(await checkNativeCollectionBuild(join(root,"second"),suite,join(root,"first")),rows);
	const test=sha256(git("show",corpusCandidate+":tests/native-collections.test.mjs"));
	assert.equal(raw.toString(),canonicalJson({candidate: corpusCandidate,verifier: nativeFieldOrigin.verifier,suite,test,rows}));
	assert.deepEqual(events.filter(e=>e.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	for(const p of ["first","second"]) originals[p]={tap: sha256(await file(p+"/run.tap")),report: sha256(await file(p+"/report.json"))};
	for(const r of rows)
	{
		const archive=await file("first/"+r.path+"/handoff/"+r.archive.path),name="collections-1.0.0-"+r.profile;
		assert.equal(sha256(archive),r.archive.sha256);const files=unpack(archive,name);
		const bytes=files.get("lean-bridge-package.json"),m=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(m));
		assert.deepEqual([m.kind,m.ecosystem,m.profile,m.glibcMinimumVersion,m.runtimeIdentity,m.bindingIrSha256],["lean-bridge-native-c-package",r.profile,"native-library-v1","2.38",r.runtime,r.binding]);
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());assert.equal(sha256(canonicalJson(m.files)),r.files);
		for(const [p,f] of Object.entries(m.files))
		{const b=files.get(p);assert.deepEqual([b.length,sha256(b)],[f.bytes,f.sha256]);}
		const header=files.get(r.profile==="c" ? "include/collections.h" : "include/collections.hpp");
		assert.equal(sha256(header),r.header);assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),r.runtime);
		const model=files.get("share/lean-bridge/component/model.json");assert.equal(sha256(model),r.model);
		assert.deepEqual(JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")),JSON.parse(model).bindingIr);
		for(const {path,sha256: h} of r.executed.loadedLibraries) assert.equal(m.files[path].sha256,h);
		r.manifest=sha256(bytes);
	}
	return {test,comparison: sha256(raw),originals,rows};
}

/**
 * Scope claims to actual public field declarations and assertions in full and output-only programs.
 *
 * @param ir - Shipped binding model.
 * @param host - C or C++.
 * @param mode - Full or result-only package.
 * @param header - Installed public record declaration.
 * @param client - Original compiled program.
 */
export function nativeNestedWitness(ir,host,mode,header,client)
{
	assert.ok(["c","cpp"].includes(host) && ["full","result-only"].includes(mode));const c=host==="c";
	const packet=ir.types.find(t=>t.id==="lean:NestedCheckedRecords.Packet");assert.deepEqual(packet.source.extensions["lean-lang.org/erased-proofs"].fields,["linked"]);
	const expected=c ? "struct nestedcheckedrecords_gmp_packet {\n  nestedcheckedrecords_gmp_nat digit;\n  nestedcheckedrecords_gmp_nat word;\n};"
		: "struct Packet {\n  Nat digit{};\n  Nat word{};\n  friend bool operator==(const Packet&, const Packet&) = default;\n};";
	assert.ok(header.includes(expected));assert.ok(client.includes(c ? "packet_is(&array.data[0], 0, next)" : "array[0] == Packet{0, value + 1}"));
	if(mode==="result-only") return ["checked-record/result"];
	nestedFinField(ir);assert.deepEqual(ir.types.find(t=>t.id==="lean:NestedCheckedRecords.Holder").fields.find(f=>f.name==="packet").type,{kind: "named",id: packet.id});
	for(const term of c ? ["nestedcheckedrecords_first(&first","nestedcheckedrecords_in_holder(&holder","packet_set(&rows[0], round % 10, input)","0.packet.digit is not below its Fin 10 bound"]
		: ["api::first(invalid)","api::in_holder(api::Holder{Packet{3, 1}, 9})","Packet valid{round % 10, Nat(round) + 10}","0.packet.digit is not below its Fin 10 bound"]) assert.ok(client.includes(term),term);
	return ["checked-record/parameter","checked-record/result","checked-record/field","fin/field","proof/field"];
}

/**
 * Replay the candidate's own positive checker. Its hosted negative controls are authenticated by the exact verification log digest.
 *
 * @param root - One independent route/mode upload.
 * @param suite - Hosted suite name.
 * @param events - Actual job log.
 * @param cwd - Clean candidate checkout.
 */
export async function replayNativeNested(root,suite,events,cwd)
{
	const [,route,mode]=/^native-nested-(ordinary|reviewed)-(full|result-only)$/u.exec(suite),base=join(root,"records",route,mode);
	const read=async p=>{assert.match(p,/^[\w.+/-]+$/u);assert.ok(p.split("/").every(k=>k && k!=="." && k!==".."));return readFile(join(base,p));};
	const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers/nested-checked-record-native-"+n+".mjs")));
	const {assertNestedCheckedRecordNativeCiTap}=await helper("ci-report"),{checkNestedCheckedRecordNativeReport}=await helper("report");
	const tap=await readFile(join(root,"run.tap"),"utf8");assertNestedCheckedRecordNativeCiTap(tap,route,mode);
	const checked=await readFile(join(root,"verification.json")),reported=JSON.parse(checked);assert.equal(checked.toString(),canonicalJson(reported));
	const tail="/nested-fields/"+route+"-"+mode+"/verification.json";
	assert.equal(events.filter(e=>e.startsWith(sha256(checked)+"  /") && e.endsWith(tail)).length,1);
	const facts=await checkNestedCheckedRecordNativeReport(read,{route,mode,producerCommit: corpusCandidate,runtime: {platform: "linux",arch: "x64",glibc: "2.39"},floor: "2.38",maxLoad: 12});
	const controls={recordControls: route==="ordinary" ? 31 : 33,reportControls: 34,resourceControls: 5,modelControls: 4,packageControls: 2};
	assert.deepEqual(reported,{...facts,...controls});
	const source=await read("report.json"),report=JSON.parse(source),build=report.builds[0];assert.deepEqual(report.builds,[build,build]);
	const ir=JSON.parse(await read("build-0/model.json")).bindingIr,callers={};
	for(const {profile,artifact} of facts.packages)
	{
		const h=profile,client=await read("consumers/"+h+"."+h),header=h==="c" ? "include/detail/nestedcheckedrecords_gmp.h" : "include/nestedcheckedrecords.hpp";
		const file="nestedcheckedrecords-1.0.0-"+h+"/"+header,jar=join(base,"handoff",artifact.path);
		const api=execFileSync("tar",["-xzOf",jar,file],{maxBuffer: 6<<20}),manifest=JSON.parse(await read(h+"/lean-bridge-package.json"));
		assert.equal(sha256(api),manifest.files[header].sha256);const r=report.reports.find(k=>k.profile===h);assert.equal(r.consumerSha256,sha256(client));
		callers[h]={source: sha256(client),header: sha256(api),runtime: manifest.runtimeIdentity,executable: r.executableSha256,positions: nativeNestedWitness(ir,h,mode,api.toString(),client.toString())};
	}
	return {test: sha256(await readFile(join(cwd,"tests/helpers/nested-checked-record-native-installed-tests.mjs"))),report: sha256(source),verification: sha256(checked),tap: sha256(tap),facts,controls,build,callers};
}

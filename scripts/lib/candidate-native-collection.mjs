/** @file Authenticate the installed Records.Primitives and nested record fields in C and C++. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { nativeCollectionConsumer } from "../../tests/helpers/native-collection-consumers.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const nativeCollectionsTitle="installed C/C++ arrays and records preserve values on both source paths";
const routes=["ordinary-source","reviewed-ir"],hosts=["c","cpp"];
const hash=x=>assert.match(x,/^[0-9a-f]{64}$/u);

/**
 * Check named fields in the exact record passed to recordInspect and recordShuffle.
 *
 * @param ir - Binding IR from the built component.
 */
export function copiedRecordShapes(ir)
{
	const named=n=>({kind: "named",id: "lean:Records."+n});
	const record=n=>{const xs=ir.types.filter(t=>t.id===named(n).id && t.kind==="record");assert.equal(xs.length,1);return xs[0];};
	const decl=n=>{const xs=ir.declarations.filter(t=>t.id==="lean:Collections."+n);assert.equal(xs.length,1);return xs[0];};
	const primitive=record("Primitives"),inspect=decl("recordInspect"),shuffle=decl("recordShuffle"),packet=record("Packet");
	assert.deepEqual(inspect.parameters.map(p=>p.type),[named("Primitives")]);assert.deepEqual(inspect.result.type,{kind: "primitive",name: "bool"});
	assert.deepEqual(shuffle.parameters.map(p=>p.type),[named("Packet")]);assert.deepEqual(shuffle.result.type,named("Packet"));
	assert.deepEqual(primitive.fields.map(f=>[f.name,f.type]),Object.entries(primitiveFields).map(([n,t])=>[n,{kind: "primitive",name: t}]));
	const array=t=>({kind: "apply",constructor: "array",arguments: [t]});
	assert.deepEqual(packet.fields.find(f=>f.name==="values").type,array(array(named("Primitives"))));
	assert.deepEqual(packet.fields.find(f=>f.name==="single").type,named("Single"));
	return [...Object.values(primitiveFields),"array","record"];
}

/**
 * Verify concrete field mutations in the public native program.
 *
 * @param ir - Shipped contract.
 * @param host - C or C++.
 * @param caller - Compiled consumer source.
 */
export function nativeCollectionFields(ir,host,caller)
{
	const shapes=copiedRecordShapes(ir);assert.ok(hosts.includes(host));const c=host==="c";
	const consume=term=>assert.ok(caller.includes(term),"Missing "+host+" field witness: "+term);
	consume("arrays(); records(); deep(); ownership();");consume("for (unsigned field=0;field<18;++field)");consume("switch (field)");
	for(const [i,k] of Object.keys(primitiveFields).slice(1).entries())
	{
		const m=k==="char" ? "char_" : k,p=(c ? "p." : "wrong.")+m;
		const a=caller.indexOf("case "+i+":",caller.indexOf("switch (field)"));
		assert.ok(a>=0 && caller.slice(a,caller.indexOf("break;",a)).includes(p),"Missing mutation for "+m);
	}
	const terms=c ? ["p.unit=1; INVALID(collections_record_inspect(&p,&accepted,&error)); p.unit=0;","CHECK(!accepted);","same_primitives(&p,&out.values.data[row].data[i])","CHECK(out.single.value==0","CHECK(out.values.length==3"]
		: ["std::vector<std::monostate> check0{p.unit};","CHECK(!call([&] { return api::record_inspect(wrong); }))","api::record_shuffle(original); }); CHECK(output==expected)","auto empty=original; empty.values.clear()"];
	for(const t of terms) consume(t);
	return shapes;
}

/**
 * Validate the two relocated runs, actual loaded libraries and fault controls.
 *
 * @param r - Original native test result (one public caller).
 * @param client - Pinned generated public C or C++ source.
 */
export function nativeCollectionExecution(r,client)
{
	const h=r.profile;assert.ok(hosts.includes(h));assert.equal(sha256(client),r.consumerSha256);
	for(const k of ["offlineInstall","compilerFreeExecution","relocatedInstallation","publicApiOnly","sourceRemovedBeforeInstallation","handoffRemovedBeforeExecution","installedFilesUnchanged","repeatExecution"]) assert.equal(r[k],true,k);
	assert.equal(r.runs.length,2);const [first,second]=r.runs;assert.deepEqual(second,first);
	assert.ok(first.checks>50000 && first.calls>2400 && first.rejected>=10);assert.ok(h==="c" ? first.allocationFailures===0 : first.allocationFailures>10);
	const libs=first.loadedLibraries,names=libs.map(l=>l.path);assert.equal(new Set(names).size,names.length);
	assert.equal(names.length,h==="c" ? 6 : 4);
	for(const name of ["lib/libcollections.so","lib/liblean_bridge_native.so","lib/libleanshared.so",...h==="c" ? ["lib/libcollections_gmp.so","lib/libgmp.so.10"] : []]) assert.ok(names.includes(name));
	assert.ok(names.some(s=>/^lib\/libcomponent_[0-9a-f]+\.so$/u.test(s)));
	for(const l of libs)
	{const {path,...file}=l;assert.deepEqual(r.installedFiles[path],file);hash(file.sha256);assert.ok(file.bytes>0);}
	assert.equal(r.faults.native.realLeanExecution,true);assert.equal(r.faults.native.trackedLiveAllocationsAfterEveryFailure,0);
	assert.ok(r.faults.native.allocationFailures>0);assert.deepEqual(r.faults.native.sanitizers,["address","leak","undefined"]);
	hash(r.executableSha256);hash(r.dependency.sha256);
	const header=r.installedFiles[h==="c" ? "include/collections.h" : "include/collections.hpp"].sha256;hash(header);
	return {caller: r.consumerSha256,header,executed: first,dependency: r.dependency.sha256,files: sha256(canonicalJson(r.installedFiles))};
}

/**
 * Compare independent builds on each author route, retaining the original test reports.
 *
 * @param folder - One producer pass.
 * @param suite - Exact candidate suite name.
 * @param shared - Reuse the already verified byte-identical first archive after deduplication.
 */
export async function checkNativeCollectionBuild(folder,suite,shared)
{
	assert.equal(suite,"native-collections");checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),nativeCollectionsTitle);
	const {reports}=JSON.parse(await readFile(join(folder,"report.json")));assert.deepEqual(reports.map(r=>[r.path,r.profile]),routes.flatMap(path=>hosts.map(h=>[path,h])));
	const rows=[];
	for(const path of routes)
	{
		const d=join(folder,path),handoff=join(d,"handoff"),raw=await readFile(join(d,"model.json")),model=JSON.parse(raw);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: shared ? join(shared,path,"handoff") : handoff});
		assert.deepEqual(receipt.packages.map(p=>p.target),hosts);assert.equal(result.archives,2);
		assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),path==="reviewed-ir");assert.equal(model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
		const binding=hashBindingIr(model.bindingIr);assert.equal(model.bindingIrSha256,binding);
		for(const r of reports.filter(row=>row.path===path))
		{
			const h=r.profile,p=receipt.packages.find(v=>v.target===h),client=await nativeCollectionConsumer(h);
			assert.deepEqual(r.packages,[p]);assert.deepEqual([p.ecosystem,p.name,p.version,p.role,p.runtimeDelivery,p.profile],[h,"collections","1.0.0","component","embedded","native-library-v1"]);
			assert.equal(p.artifacts.length,1);const [archive]=p.artifacts;
			assert.equal(archive.path,"archives/collections-1.0.0-"+h+".tar.gz");
			assert.deepEqual([r.modelSha256,r.bindingIrSha256,r.sourceTreeSha256,r.receiptSha256],[sha256(raw),binding,receipt.source.treeSha256,result.receiptSha256]);
			assert.equal(r.installedFiles["share/lean-bridge/component/model.json"].sha256,sha256(raw));
			rows.push({profile: h,path,binding,model: r.modelSha256,receipt: r.receiptSha256,sourceTree: r.sourceTreeSha256,runtime: p.runtimeIdentity,archive,fields: nativeCollectionFields(model.bindingIr,h,client),...nativeCollectionExecution(r,client)});
		}
	}
	assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);return rows;
}

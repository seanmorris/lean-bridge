/** @file Inputs for Perl's two host-object field cells. None of these source checks grants installed credit. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";

const fx="tests/fixtures/",history="docs/evidence/perl-host-record-20261126/";
export const perlPairTrees={
	"ordinary-source": "43d06fcdeaebb33e8f839fdd480a129ce44a4db766680a3d476321158c05425f"
	, "reviewed-ir": "cdda13cd2990b4cc1cac01bf96bbec15a94d63a8a4357c0f4eb221a113722e6a"
	, peer: "4dc9e02e9c35a400656517594b2ac5a110661f6db75076e8bd10e8ca1d6dbf7e"
};
export const perlPairBindings={
	"ordinary-source": "af1633e8ff20ffb9e01c5d72afea2a04b385d3d9ac47ebcdb088da568b97ccc2"
	, "reviewed-ir": "c32138efa762cc326c11367303aaa92cf3673360c9b672edd140ed7607e52779"
	, peer: "d5534b2ec93f126a039418d5ff367e8e2b5d6a31c6b26d787113a4cebd3bae3a"
};
/**
 * Historical content identity and the source tree bind the full review, including prose and field order.
 *
 * @param bytes - Original archive or receipt bytes.
 */
export function perlPairReview(bytes)
{
	const r=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(r));
	assert.equal(sha256(bytes),"a384463b4285fb0c93ce358e4776ec8b88f01796cde55048892483ddb3926e64");
	assert.equal(hostPublicHash(r),perlPairBindings["reviewed-ir"]);
	const box=r.types.find(t=>t.id==="host:meter.Box");assert.deepEqual(box.host.targets,["perl"]);
	const fields=id=>r.types.find(t=>t.kind==="record"&&t.id==="lean:Gauge."+id).fields.map(f=>[f.name,f.type.id??f.type.name]);
	assert.deepEqual(fields("Pair"),[["lead","host:meter.Box"],["sample","bytes"],["sequence","nat"],["spare","host:meter.Box"]]);
	assert.deepEqual(fields("Reading"),[["held","bytes"],["source_meter","host:meter.Box"],["spare_bytes","bytes"]]);
	return r;
}
/**
 * Read the recorded pair project and release history.
 *
 * @param read - Read a retained input by name.
 */
export function perlPairHistory(read)
{
	const source=read(fx+"perl-host-record/installed.pl"),negative=read(fx+"perl-host-record/failures.pl");
	const inputs={},cfgs=["5.36.3","5.38.2"].flatMap(v=>["x86_64-linux","x86_64-linux-thread-multi"].flatMap(a=>["prebuilt-only","build-xs"].map(m=>[v,a,m].join("/")))).sort();
	for(const [route,name] of [["ordinary-source","ordinary"],["reviewed-ir","reviewed"],["peer","peer"]])
	{
		const bytes=read(history+name+".package-set.json"),receipt=JSON.parse(bytes);
		assert.deepEqual(receipt.profiles.map(p=>[p.id,p.bindingIrSha256]),[["native-perl-host-v1",perlPairBindings[route]]]);
		assert.equal(receipt.source.treeSha256,perlPairTrees[route]);
		assert.deepEqual(receipt.packages.map(p=>[p.target,p.role,p.name]),[["cpan","component",name==="peer"?"LeanBridge-Inspector":"LeanBridge-Gauge"],["cpan","runtime","LeanBridge-Runtime"]]);
		inputs[route]={receipt: sha256(bytes),runtime: receipt.packages[1].artifacts};
		if(route==="peer")continue;
		const e=JSON.parse(read(history+name+".execution.json"));
		assert.deepEqual([e.route,e.packageSetSha256,e.sourceSha256,e.failureClientSha256,e.peerReceiptSha256],[name,sha256(bytes),sha256(source),sha256(negative),sha256(read(history+"peer.package-set.json"))]);
		assert.deepEqual(e.clients.map(c=>[c.version,c.arch,c.mode].join("/")).sort(),cfgs);
		for(const c of e.clients)
		{
			assert.equal(c.stdout,"record identity, Math::BigInt copy, exception identity and cross-package last owner passed");
			assert.equal(c.recovered,"partial result released the meter, invalid input made no call, foreign owner refused and binding remained usable");
			assert.deepEqual(Object.keys(c.xs).sort(),["Gauge","Inspector","Runtime"]);Object.values(c.xs).forEach(h=>assert.match(h,/^[a-f0-9]{64}$/u));
		}
	}
	for(const who of ["ordinary-source","reviewed-ir"])assert.deepEqual(inputs[who].runtime,inputs.peer.runtime);
	return inputs;
}
/**
 * Materialize each author from explicit inputs, never an earlier build's work directory.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param read - Read a retained input by name.
 * @param review - Reviewed binding input.
 */
export async function stagePerlPairProject(root,route,read,review)
{
	assert.ok(Object.hasOwn(perlPairTrees,route));const peer=route==="peer",module=peer?"Inspector":"Gauge";
	assert.equal(review!==undefined,route==="reviewed-ir");
	const base=n=>read(fx+"perl-host-project/"+n),config=JSON.parse(base("lean-bridge.exports.json"));
	config.targets.cpan.module="LeanBridge::"+module;config.modules=[module];
	if(route==="reviewed-ir")
	{perlPairReview(Buffer.from(canonicalJson(review)));delete config.exports;}
	else config.exports=peer?["Inspector.increment"]:["createPair","flip","sumRead","choose","duplicateSample"].map(n=>"Gauge."+n);
	const from=peer?"Rust":"Dotnet",lean=read(fx+(peer?"rust-host-record/Inspector.lean":"dotnet-host-record/Workshop.lean")).toString();
	assert.ok(lean.includes("import LeanBridge.Host."+from));
	const files={
		"LICENSE": read("LICENSE")
		, "lean-toolchain": base("lean-toolchain")
		, "lean-bridge.hosts.json": base("lean-bridge.hosts.json")
		, "lakefile.toml": 'name="'+module.toLowerCase()+'"\nversion="1.0.0"\n[[lean_lib]]\nname="'+module+'"\n'
		, "lean-bridge.exports.json": canonicalJson(config)
		, [module+".lean"]: lean.replaceAll("LeanBridge.Host."+from,"LeanBridge.Host.Perl")};
	if(review)files["public.binding-ir.json"]=canonicalJson(review);
	await mkdir(root);for(const [name,data] of Object.entries(files))await writeFile(join(root,name),data,{flag: "wx"});
	return root;
}

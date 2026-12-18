/** @file Bind compiler-erased proof arguments to the exact deployed C, C++ and Wasmtime clients. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directProofErasureModule,directProofErasureReview,assertDirectProofErasureIr} from "../../tests/helpers/direct-proof-erasure-fixture.mjs";
import {directProofErasureNativeRecordNames} from "../../tests/helpers/direct-proof-erasure-packages.mjs";
import {checkDirectProofErasureNativeRecords} from "../../tests/helpers/direct-proof-erasure-native-report.mjs";
import {checkDirectProofErasureWitRecords} from "../../tests/helpers/direct-proof-erasure-wit-report.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {defaultsProduct,defaultsProfiles,inspectSignatureRecords} from "./successor-native-defaults.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const proofHarness="ca279e6c8af2bb1809e2b45d90982f3bf760d60f";
export const proofTrees={native: {ordinary: "4c761fd334e42305ef082e889ae8a22dfa192ca1acd9e8bda31824e9625fdbaa",reviewed: "233718366408374fce58de2e9ead0c719384c4ddbffee8d16d58cd5c7dc52d81"},wit: {ordinary: "76cd574f9c92ce2eb587ea326a1c03108c3c1b977656f02c8b7076daf0b7ead1",reviewed: "6614df35d7d9791f73ea89e57b6626feb8c733269c60911eaed495bb40380b82"}};
export const proofSources={c: "6e241a29da88cc0694e62906c3201002da4d238e1513ed0c8088c270df70599e",cpp: "115c762e717cba43216ba6a481dce21c358ddb1d66a3124141bf7d1a77b45496","wit-wasi": "3c2cffedb3ee71523f1dba11d4e15e90c4909bd423fdd78cb49c1a1803c0d156"};
const name="directprooferasure",stages=["installed","moved","reoccupied"],hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const paths=(providers,prefix)=>Object.fromEntries(Object.entries(providers).map(([n,id])=>[n,{file: prefix+"/lib/"+n,sha256: id}]));
/**
 * Validate three actual loader traces for each install method, including the original application executable.
 *
 * @param row - Digest-bound public client and library providers.
 */
export function checkProofDeployment(row)
{
	const {profile,providers,deployment,stock,stem,binary}=row;assert.ok(Object.hasOwn(proofSources,profile));hex(binary);assert.equal(row.caller,proofSources[profile]);
	const wit=profile==="wit-wasi",libs=Object.keys(providers).sort(),component=libs.filter(n=>/^libcomponent_[a-f0-9]{20}\.so$/u.test(n));
	assert.equal(component.length,1);const gmp=profile==="c"&&Object.hasOwn(providers,"libgmp.so.10");
	assert.deepEqual(libs,[...component,"lib"+name+".so","liblean_bridge_native.so","libleanshared.so",...wit?["libwasmtime.so","lib"+name+"_wasmtime.so"]:gmp?["libgmp.so.10","lib"+name+"_gmp.so"]:[]].sort());
	Object.values(providers).forEach(hex);assert.equal(stem,name+"-1.0.0-"+profile);assert.deepEqual(Object.keys(deployment).sort(),stages);
	assert.equal(row.runtimeParameters,1);assert.equal(row.proofSlots,0);assert.equal(row.rejection.rejected,true);assert.equal(row.rejection.relocated,true);
	if(wit)
	{
		assert.equal(stock,null);assert.equal(row.rejection.suppliedArguments,3);assert.equal(row.rejection.diagnostic,"Unknown export, invalid WIT input or 16 MiB conversion limit");
	}
	else
	{
		assert.match(row.rejection.diagnostic,/too many arguments|no matching function|requires 1 argument|candidate/iu);
		assert.deepEqual(Object.keys(stock.binaries).sort(),["proof-config","proof-pkg"]);Object.values(stock.binaries).forEach(hex);assert.deepEqual(Object.keys(stock.stages).sort(),stages);
	}
	for(const s of stages)
	{
		const prefix=profile+(s==="installed"?"":"-relocated")+"/"+stem;
		assert.deepEqual(deployment[s],{binary,stdout: sha256("direct-proof-"+profile+":1005\n"),providers: paths(providers,prefix)});
		if(!wit)
		{
			const found=paths(providers,s==="installed"?stem:"moved sdk");
			assert.deepEqual(stock.stages[s],{"proof-pkg": found,"proof-config": found});
		}
	}
}
/**
 * Reconstruct metadata, negative controls, provider selection and proof erasure from their original files.
 *
 * @param root - Route records with sibling TAP.
 * @param kind - C/C++ or Wasmtime.
 * @param route - Ordinary or reviewed.
 * @param product - Immutable product revision that supplied this package set.
 */
export async function inspectProofRoute(root,kind,route,product=defaultsProduct)
{
	assert.ok(Object.hasOwn(proofTrees,kind)&&Object.hasOwn(proofTrees[kind],route));const wit=kind==="wit";
	checkCorpusTap(await readFile(root+".tap","utf8"),(wit?"installed direct proof-erasure WIT package reproduces and relocates ":"installed direct proof-erasure native packages reproduce and relocate ")+route);
	return inspectSignatureRecords(root,kind,route,{
		tree: proofTrees[kind][route],sources: proofSources,name,api: name
		, module: directProofErasureModule,review: directProofErasureReview()
		, recordNames: directProofErasureNativeRecordNames
		, check: wit?checkDirectProofErasureWitRecords:checkDirectProofErasureNativeRecords
		, ir: ir=>assertDirectProofErasureIr(ir,directProofErasureModule,[route==="ordinary"?"arg0":"value"])
		, extra: h=>[h+"/proof-argument-negative."+(h==="cpp"?"cpp":"c")]
		, finish: (r,o,m,files)=>{
			assert.deepEqual([m.kind,m.version],[wit?"lean-bridge-ordinary-wit-package":"lean-bridge-native-c-package","1.0.0"]);
			const record=p=>JSON.parse(files.get(p)),adapter=record("share/lean-bridge/native-c-adapter.json"),component=record("share/lean-bridge/component/native-component.json");
			const required=[adapter.library,component.library,"liblean_bridge_native.so","libleanshared.so"];
			if(m.exactIntegers==="gmp-6.3.0")required.push(adapter.gmp.library,"libgmp.so.10");
			if(wit)required.push(record("native-wit-adapter.json").library,"libwasmtime.so");
			const libs=Object.fromEntries(required.map(n=>[n,m.files["lib/"+n].sha256]));
			assert.deepEqual(r.providers,libs);Object.assign(r,{stock: o.stock??null,runtimeParameters: o.runtimeParameters,proofSlots: o.proofSlots,rejection: o.negativeProofArgument});checkProofDeployment(r);
		}
	},product);
}
/**
 * Credit proof/parameter and proof/signature, not a value parameter, proof result or compiler refusal.
 *
 * @param rows - Six deployed packages.
 * @param product - Immutable product revision that supplied this package set.
 */
export function proofPositions(rows,product=defaultsProduct)
{
	assert.ok([defaultsProduct,workshopPackageProduct].includes(product));
	assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,6);assert.equal(new Set(rows.map(r=>r.receipt)).size,4);
	const ids=[];
	for(const [kind,trees] of Object.entries(proofTrees))for(const [route,tree] of Object.entries(trees))
	{
		const profiles=defaultsProfiles(kind),rr=rows.filter(r=>r.route===route&&profiles.includes(r.profile));
		assert.deepEqual(rr.map(r=>r.profile).sort(),profiles);
		for(const k of ["model","binding","receipt","report"])assert.equal(new Set(rr.map(r=>r[k])).size,1,k);
		for(const r of rr)
		{
			assert.equal(r.tree,tree);assert.equal(r.archive.path,"archives/"+r.stem+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const id of [r.header,r.runtime,r.manifest,r.binding,r.receipt,r.model,r.report,r.archive.sha256])hex(id);
			const facts=kind==="wit"?{profile: "wit-wasi",checks: 1005,executions: 2,rejectedProofArguments: 1}:{profiles,checks: 2010,executions: 4,rejectedProofArguments: 2};
			assert.equal(canonicalJson(r.summary),canonicalJson({route,producerCommit: product,...facts}));checkProofDeployment(r);
			for(const site of ["parameter","signature"])ids.push([r.profile,"proof",route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));
		}
	}
	assert.equal(new Set(ids).size,12);return ids.sort();
}

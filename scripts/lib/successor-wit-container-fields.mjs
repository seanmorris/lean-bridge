/** @file Exercise the original Wasmtime Packet callers, tying their changed field to the installed component's public type. */
import assert from "node:assert/strict";
import {appendFile,copyFile,cp,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr,nativeAliasSignatures} from "../../tests/helpers/native-alias-fixture.mjs";
import {listReviewedIr,listSignatures} from "../../tests/helpers/list-fixture.mjs";
import {checkWitAliasManifest,validateWitAliasSignatures,witAliasConsumer} from "../../tests/helpers/wit-alias-fixture.mjs";
import {validateWitListSignatures,witListConsumer} from "../../tests/helpers/wit-list-fixture.mjs";
import {checkWitVariantManifest,validateWitVariantSignatures,witVariantConsumer,witVariantReviewedIr,witVariantSignatures} from "../../tests/helpers/wit-variant-fixture.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";

// Public source trees, caller digests and expected observations match the original
// wit-{aliases,lists,variants}-20260921 receipts. Those older results are not successor evidence.
const suites={
	aliases: {
		module: "Aliases",folder: "native-aliases"
		, trees: {"ordinary-source": "0d2f6e80ef39d40561730f798b7a904ecfa6271d3ae5a14e219f2000c90ff13e","reviewed-ir": "4d74ecd4f318f412d5141fd1f934b05ede516990e100d16cdc6e0136977a717e"}
		, lean: "29856b6d40ab2165b968c4a96d10dabac3b00ab2bdc3253f0f28e3fb68449e9b"
		, caller: "033d332f5aa0bd8d6f2ca3d6408fbee4350d0c4976f01bb2a83d4364bb7d7426"
		, document: "46ba3e04e7c2bad9a455d2c7e7ade04cf05b9bfa3f2bfcde511ca523af297563"
		, outcome: {checks: 409138,calls: 2653,rejections: 43,aliases: 27}
		, makeReview: nativeAliasReviewedIr,exports: nativeAliasSignatures
		, source: witAliasConsumer,signatures: validateWitAliasSignatures
		, manifest: checkWitAliasManifest,shape: "alias"
	}
	, lists: {
		module: "Lists",folder: "npm-lists"
		, trees: {"ordinary-source": "7b000637b995533d4fe5012c8ee635eda8fc059a10c83647616d41f8314710ab","reviewed-ir": "d3718bca968d57a34528e98a114562c67bc78476e6f67b67710e3f15b4343bfa"}
		, lean: "410007916439f78046c9fcb45672ceab64b8020d66e19f940dd58e787888ee38"
		, caller: "ed93d6d46b9742febdf9284220b76b5350ec2c3d41358ac1c5f071de0d7314a6"
		, document: "c96dd2a962a7034e806902705fd0ac23d0f208d2a51f66b2bf0a9b4e18f61ee3"
		, outcome: {checks: 721296,calls: 2651,rejections: 60}
		, makeReview: listReviewedIr,exports: listSignatures
		, source: witListConsumer,signatures: validateWitListSignatures,shape: "list"
	}
	, variants: {
		module: "Variants",folder: "native-variants",shape: "variant"
		, modules: ["Variants","Variants.Extra","WitVariants"]
		, trees: {"ordinary-source": "fb68c45fa449b33048139aa83cbcca82142363ad1a111993c41377392afe01fc","reviewed-ir": "330d49b3599fc8eb53f0d9af66a78ea3a33852e648c5292252e4eeed442fd465"}
		, lean: "b1ea2c169d60cb150f5f875067f6e872157e58c66a511cef052ba9ddf5630255"
		, caller: "6ba07ce06b8a1fd6ff2377778502e79398beea788f7b1126f8aea0616e6c3318"
		, document: "0710b16ec5371f20ffc215979e63c84c6eb6941a862073662b940b16253197cd"
		, outcome: {checks: 476219,calls: 1936,rejections: 53,families: 10,constructors: 281,wideCases: 257}
		, makeReview: witVariantReviewedIr,exports: witVariantSignatures
		, source: witVariantConsumer,signatures: validateWitVariantSignatures
		, manifest: checkWitVariantManifest
	}
};
const hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),hash=v=>sha256(canonicalJson(v));
/**
 * Bind the exact caller and selected field, independently reviewed source and all observed post-move providers.
 *
 * @param name - Package under test.
 */
export function witContainerFields(name)
{
	assert.ok(Object.hasOwn(suites,name));const spec=suites[name],{trees}=spec,stem=name+"-1.0.0-wit-wasi";
	const review=()=>{const ir=spec.makeReview();assert.equal(hash(ir),spec.document);return ir;};
	const config=route=>{
		assert.ok(Object.hasOwn(trees,route));return {schemaVersion: 1,modules: spec.modules??[spec.module],targets: {"wit-wasi": {name,version: "1.0.0"}},...route==="ordinary-source"?{exports: spec.exports.map(s=>s.name)}:{}};
	};
	const prepare=async(root,project,route,save)=>{
		const fixtures=join(root,"tests/fixtures");await cp(join(fixtures,"onboarding",spec.folder),project,{recursive: true});
		if(name==="variants")
		{
			await mkdir(join(project,"Variants"),{recursive: true});
			await copyFile(join(fixtures,"variant-consumers/Extra.lean"),join(project,"Variants/Extra.lean"));
			await copyFile(join(fixtures,"variant-consumers/WitVariants.lean"),join(project,"WitVariants.lean"));
			await appendFile(join(project,"lakefile.toml"),'\n[[lean_lib]]\nname = "WitVariants"\n');
		}
		await save(join(project,"lean-bridge.exports.json"),config(route));if(route==="reviewed-ir")await save(join(project,"reviewed.binding-ir.json"),review());
	};
	const programs=async()=>{
		const original=Buffer.from(await spec.source());assert.equal(sha256(original),spec.caller);return {original};
	};
	const contract=ir=>name==="variants"?variantPacketFields(ir)[0]:containerMemberContract(ir,name),value={hostVersion: "42.0.1",primitives: 19,copiesSurviveSessionClose: true,results: [],...spec.outcome};
	const inspect=(dir,route,blobs=join(dir,"handoff"))=>inspectWitValuePackage(dir,route,blobs,{
		name,module: spec.module,lean: spec.lean,expected: review()
		, config: config(route),tree: trees[route],contract
		, checkPackage: (files,ir)=>{if(spec.manifest)spec.manifest(JSON.parse(files.get("binding-manifest.json")),ir);}
	});
	const {check,positions}=singleWitCallerEvidence({name,stem,trees,contract: ()=>contract(review()),caller: ()=>spec.caller,value,sites: route=>[["wit-wasi",spec.shape,route,"field"].join("/")]});
	return {name,stem,trees,label: spec.module+" WIT",scope: "successor-wit-"+name+"-fields",prepare,review,config,programs,signatures: spec.signatures,inspect,check,positions};
}
/**
 * Check all stages of both cold installs without accepting a different host program or package.
 *
 * @param spec - Package, route-specific source and independently observed contract.
 */
export function singleWitCallerEvidence(spec)
{
	const {name,stem,trees,contract,caller,value,sites}=spec;
	const check=(trial,providers,route)=>{
		const names=Object.keys(providers).sort(),components=names.filter(n=>/^libcomponent_[0-9a-f]{20}\.so$/u.test(n));assert.equal(components.length,1);
		assert.deepEqual(names,[...components,"lib"+name+".so","lib"+name+"_wasmtime.so","liblean_bridge_native.so","libleanshared.so","libwasmtime.so"].sort());Object.values(providers).forEach(hex);
		hex(trial.author);hex(trial.consumer);assert.deepEqual(Object.keys(trial.clients),["original"]);
		const c=trial.clients.original;hex(c.binary);assert.equal(c.source,caller(route));assert.deepEqual(Object.keys(c.stages).sort(),["installed","moved","reoccupied"]);
		for(const [stage,o] of Object.entries(c.stages))
		{
			const prefix=stage==="installed"?"installed":"moved";
			assert.deepEqual(o,{binary: c.binary,value,providers: Object.fromEntries(names.map(n=>[n,{file: prefix+"/lib/"+n,sha256: providers[n]}]))});
		}
	};
	const positions=rows=>{
		assert.deepEqual(rows.map(r=>r.route),Object.keys(trees));const roots=[];
		for(const r of rows)
		{
			assert.equal(r.tree,trees[r.route]);assert.equal(r.contract,hash(contract()));assert.equal(r.archive.path,"archives/"+stem+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const h of [r.model,r.binding,r.archive.sha256,r.receipt,r.runtime,r.component,r.manifest])hex(h);
			assert.equal(r.trials.length,2);for(const t of r.trials)
			{check(t,r.providers,r.route);roots.push(t.author,t.consumer);}
		}
		assert.equal(new Set(roots).size,8);assert.notEqual(rows[0].archive.sha256,rows[1].archive.sha256);assert.notEqual(rows[0].receipt,rows[1].receipt);
		return rows.flatMap(r=>sites(r.route));
	};
	return {check,positions};
}

/** @file Open the exact wheel, gem and crate and check the compiler and bounded public API inside them. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readOwnedPerlCallbackVariantTar as openTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {checkNominalPrimitiveSubtypeRubyArchive as openGem} from "../../tests/helpers/nominal-primitive-subtype-ruby-archive.mjs";
import {callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {inspectCorpusWheel} from "./candidate-python-corpus.mjs";
import {checkRustVendor} from "./candidate-rust-corpus.mjs";
import {languageFinContract,finLanguageTrees} from "./candidate-language-fin.mjs";

const names={pypi: "reviewedcallbacks-1.0.0-py3-none-manylinux_2_38_x86_64.whl",rubygems: "reviewedcallbacks-1.0.0-x86_64-linux.gem",cargo: "reviewedcallbacks-1.0.0.crate"};
/**
 * Verify every archive member against its native package receipt, including the installed declaration model.
 *
 * @param dir - Original handoff directory with archives and package-set receipt.
 * @param pkg - Selected immutable target entry.
 * @param route - Ordinary Lean configuration or independently reviewed source.
 */
export async function inspectLanguageFinPackage(dir,pkg,route)
{
	const target=pkg.target,[file]=pkg.artifacts,path=join(dir,file.path);
	assert.deepEqual([pkg.artifacts.length,file.path,pkg.name,pkg.version,pkg.ecosystem,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires],[1,"archives/"+names[target],"reviewedcallbacks","1.0.0",target,"component","native-library-v1","embedded",[]]);
	const archive=await readFile(path);assert.equal(archive.length,file.bytes);assert.equal(sha256(archive),file.sha256);
	const base=target==="pypi"?"lean_reviewedcallbacks/lean_bridge/":"lean-bridge/",innerPath=base+"package-receipt.json";
	let members,inner,embedded,lock=null;
	if(target==="pypi")
	{
		({members,inner,embedded}=await inspectCorpusWheel(archive,pkg.name,"lean_reviewedcallbacks"));
		const meta=members.get("reviewedcallbacks-1.0.0.dist-info/METADATA").toString().split("\n\n",1)[0];
		assert.match(meta,/^Requires-Python: >=3\.11$/mu);assert.doesNotMatch(meta,/^Requires-Dist:/mu);
	}
	else if(target==="rubygems")
	{
		const data=execFileSync("tar",["-xOf",path,"data.tar.gz"],{maxBuffer: 96<<20});
		const raw=execFileSync("tar",["-xzOf","-",innerPath],{input: data,maxBuffer: 8<<20});
		embedded=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(embedded));inner=sha256(raw);
		const files={...embedded.files,[innerPath]: {bytes: raw.length,sha256: inner}};
		members=openGem({archive,artifact: file,files,receiptBytes: raw});
	}
	else
	{
		assert.equal(target,"cargo");members=openTar(archive,"reviewedcallbacks-1.0.0");
		const raw=members.get(innerPath);embedded=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(embedded));inner=sha256(raw);
		assert.deepEqual([...members.keys()].sort(),[...Object.keys(embedded.files),innerPath].sort());
		for(const [p,entry] of Object.entries(embedded.files))
		{const b=members.get(p);assert.deepEqual({bytes: b.length,sha256: sha256(b)},entry,p);}
		assert.ok(!members.has("build.rs"));lock=members.get("Cargo.lock");assert.ok(lock);
	}
	const raw=members.get(base+"component/model.json"),model=JSON.parse(raw),ir=model.bindingIr,binding=hashBindingIr(ir);
	assert.deepEqual(JSON.parse(members.get(base+"component/binding-ir.json")),ir);assert.equal(reviewedContractDifference(callbackFinReviewedIr(),ir),null);
	const contract=languageFinContract(ir);assert.equal(model.sourceIdentity.sourceTreeSha256,finLanguageTrees[route]);
	assert.deepEqual(embedded.sourceIdentity,model.sourceIdentity);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed");
	if(route==="reviewed") assert.equal(model.sourceIdentity.reviewedBindingIr.sourceSha256,sha256(canonicalJson(callbackFinReviewedIr())));
	assert.deepEqual([embedded.name,embedded.version,embedded.bindingIrSha256,model.bindingIrSha256,embedded.runtimeIdentity],[pkg.name,pkg.version,binding,binding,pkg.runtimeIdentity]);
	assert.equal(sha256(members.get(base+"runtime.json")),pkg.runtimeIdentity);
	return {facts: {target,archive: file.sha256,inner,files: sha256(canonicalJson(embedded.files)),model: sha256(raw),binding,sourceTree: model.sourceIdentity.sourceTreeSha256,runtime: pkg.runtimeIdentity,contract},lock};
}

/**
 * Check the complete offline registry closure, not only the list of dependency names.
 *
 * @param dir - Directory with the original dependency archive and receipt.
 * @param lock - Cargo.lock taken from the shipped crate.
 */
export async function checkFinVendor(dir,lock)
{
	const desc=JSON.parse(await readFile(join(dir,"dependencies.json")));assert.equal(desc.archive,"rust-dependencies.tar.gz");
	assert.equal(desc.lockSha256,sha256(lock));const bytes=await readFile(join(dir,desc.archive));assert.equal(sha256(bytes),desc.sha256);
	const members=openTar(bytes,"dependencies"),seen=[];
	checkRustVendor(lock,desc,p=>members.get(p+"/.cargo-checksum.json"));
	for(const {directory} of desc.packages)
	{
		const path=directory+"/.cargo-checksum.json",manifest=JSON.parse(members.get(path));seen.push(path);
		for(const [relative,digest] of Object.entries(manifest.files))
		{const p=directory+"/"+relative;assert.equal(sha256(members.get(p)),digest,p);seen.push(p);}
	}
	assert.deepEqual([...members.keys()].sort(),seen.sort());return {archive: desc.sha256,lock: desc.lockSha256,files: seen.length,packages: desc.packages.length};
}

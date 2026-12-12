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
import {inspectCorpusWheel} from "./candidate-python-corpus.mjs";
import {checkRustVendor} from "./candidate-rust-corpus.mjs";
import {finReplayLane} from "./candidate-fin-replay-lanes.mjs";
import {checkedReplayLane} from "./candidate-checked-replay-lanes.mjs";

const suffix={pypi: "-py3-none-manylinux_2_38_x86_64.whl",rubygems: "-x86_64-linux.gem",cargo: ".crate"};
/**
 * Verify every archive member against its native package receipt.
 *
 * @param dir - Original handoff directory with archives and package-set receipt.
 * @param pkg - Selected immutable target entry.
 * @param name - Independently selected release name.
 * @param module - Public Python module.
 * @param wheelKind - Expected wheel receipt format.
 */
export async function openPortableRelease(dir,pkg,name,module,wheelKind)
{
	const target=pkg.target,[file]=pkg.artifacts,path=join(dir,file.path);
	const release=name+"-1.0.0",distribution=(target==="pypi"?name.replaceAll("-","_"):name)+"-1.0.0";
	assert.deepEqual([pkg.artifacts.length,file.path,pkg.name,pkg.version,pkg.ecosystem,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires],[1,"archives/"+distribution+suffix[target],name,"1.0.0",target,"component","native-library-v1","embedded",[]]);
	const archive=await readFile(path);assert.equal(archive.length,file.bytes);assert.equal(sha256(archive),file.sha256);
	const base=target==="pypi"?module+"/lean_bridge/":"lean-bridge/",innerPath=base+"package-receipt.json";
	let members,inner,embedded,lock=null;
	if(target==="pypi")
	{
		({members,inner,embedded}=await inspectCorpusWheel(archive,name,module,wheelKind));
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
		assert.equal(target,"cargo");members=openTar(archive,release);
		const raw=members.get(innerPath);embedded=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(embedded));inner=sha256(raw);
		assert.deepEqual([...members.keys()].sort(),[...Object.keys(embedded.files),innerPath].sort());
		for(const [p,entry] of Object.entries(embedded.files))
		{const b=members.get(p);assert.deepEqual({bytes: b.length,sha256: sha256(b)},entry,p);}
		assert.ok(!members.has("build.rs"));lock=members.get("Cargo.lock");assert.ok(lock);
	}
	return {members,base,embedded,inner,lock,distribution};
}

/**
 * Verify the exact Fin package's installed declaration model and metadata.
 *
 * @param dir - Original handoff directory.
 * @param pkg - Selected target entry.
 * @param route - Ordinary Lean configuration or independently reviewed source.
 * @param suite - Immutable job lane selected by the verifier.
 * @param submitted - Separately restored checked-callback author file, when applicable.
 */
export async function inspectLanguageFinPackage(dir,pkg,route,suite="language-fin",submitted)
{
	const lane=submitted?checkedReplayLane(suite,submitted):finReplayLane(suite),name=lane.packageName,review=lane.review(),target=pkg.target,[file]=pkg.artifacts;
	const {members,base,embedded,inner,lock,distribution}=await openPortableRelease(dir,pkg,name,lane.pythonModule??"lean_"+name,"lean-bridge-ordinary-python-package");let requires;
	if(target==="pypi")
	{
		const meta=members.get(distribution+".dist-info/METADATA").toString().split("\n\n",1)[0];
		assert.match(meta,/^Requires-Python: >=3\.11$/mu);requires=meta.split("\n").filter(line=>line.startsWith("Requires-Dist: ")).map(line=>line.slice(15));
		if(submitted && requires.length)assert.deepEqual(requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);else assert.deepEqual(requires,[]);
	}
	const raw=members.get(base+"component/model.json"),model=JSON.parse(raw),ir=model.bindingIr,binding=hashBindingIr(ir);
	assert.deepEqual(JSON.parse(members.get(base+"component/binding-ir.json")),ir);assert.equal(reviewedContractDifference(review,ir),null);
	const contract=lane.contract(ir);assert.equal(model.sourceIdentity.sourceTreeSha256,lane.trees[route]);
	assert.deepEqual(embedded.sourceIdentity,model.sourceIdentity);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed");
	if(route==="reviewed") assert.equal(model.sourceIdentity.reviewedBindingIr.sourceSha256,sha256(canonicalJson(review)));
	assert.deepEqual([embedded.name,embedded.version,embedded.bindingIrSha256,model.bindingIrSha256,embedded.runtimeIdentity],[pkg.name,pkg.version,binding,binding,pkg.runtimeIdentity]);
	assert.equal(sha256(members.get(base+"runtime.json")),pkg.runtimeIdentity);
	return {facts: {target,archive: file.sha256,inner,files: sha256(canonicalJson(embedded.files)),model: sha256(raw),binding,sourceTree: model.sourceIdentity.sourceTreeSha256,runtime: pkg.runtimeIdentity,contract,...submitted && target==="pypi"?{requires}:{}},lock};
}

/**
 * Check the complete offline registry closure, not only the list of dependency names.
 *
 * @param dir - Directory with the original dependency archive and receipt.
 * @param lock - Cargo.lock taken from the shipped crate.
 * @param description - Optional descriptor from an authenticated release report rather than a sidecar.
 */
export async function checkFinVendor(dir,lock,description)
{
	const desc=description??JSON.parse(await readFile(join(dir,"dependencies.json")));assert.equal(desc.archive,"rust-dependencies.tar.gz");
	return checkFinVendorBytes(await readFile(join(dir,desc.archive)),lock,desc);
}
/**
 * Match a separately retained dependency archive to the Cargo.lock inside the installed crate.
 *
 * @param bytes - Original third-party registry archive.
 * @param lock - Cargo.lock embedded in the component.
 * @param desc - Registry descriptor from the same handoff.
 */
export function checkFinVendorBytes(bytes,lock,desc)
{
	return readVerifiedFinVendor(bytes,lock,desc).facts;
}
/**
 * Return the exact regular files that passed the Cargo.lock, directory checksum and closed-member checks.
 *
 * @param bytes - Original third-party registry archive.
 * @param lock - Cargo.lock embedded in the component.
 * @param desc - Registry descriptor from the same handoff.
 */
export function readVerifiedFinVendor(bytes,lock,desc)
{
	assert.equal(desc.archive,"rust-dependencies.tar.gz");assert.equal(desc.lockSha256,sha256(lock));assert.equal(sha256(bytes),desc.sha256);
	const members=openTar(bytes,"dependencies"),seen=[];
	checkRustVendor(lock,desc,p=>members.get(p+"/.cargo-checksum.json"));
	for(const {directory} of desc.packages)
	{
		const path=directory+"/.cargo-checksum.json",manifest=JSON.parse(members.get(path));seen.push(path);
		for(const [relative,digest] of Object.entries(manifest.files))
		{const p=directory+"/"+relative;assert.equal(sha256(members.get(p)),digest,p);seen.push(p);}
	}
	assert.deepEqual([...members.keys()].sort(),seen.sort());return {members,facts: {archive: desc.sha256,lock: desc.lockSha256,files: seen.length,packages: desc.packages.length}};
}

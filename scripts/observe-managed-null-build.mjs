/** @file Observe cold single-package compiler calls for host-null and erased proof arguments. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
const language=process.env.LEAN_BRIDGE_LANGUAGE_PROOF_BUILDS,managed=process.env.LEAN_BRIDGE_MANAGED_PROOF_BUILDS;
assert.ok(!(language&&managed));
const proof=language??managed,dir=proof??process.env.LEAN_BRIDGE_MANAGED_NULL_BUILDS;assert.ok(dir);let n=0;
observeOracleBuilds(process.cwd(),async(built,original,actual)=>{
	const {projectRoot,outputRoot,targets,cache}=actual;assert.deepEqual(actual,{...original,cache: {policy: "off",directory: null}});
	const project=await realpath(projectRoot),out=await realpath(outputRoot),read=f=>readFile(join(out,f));
	assert.deepEqual([built.project,built.output,built.targets,built.profile],[project,out,targets,"native-library-v1"]);assert.equal(targets.length,1);
	const raw=await read("package-set-receipt.json"),receipt=JSON.parse(raw),modelBytes=await read("native/component/model.json"),model=JSON.parse(modelBytes);
	const cfg=await readFile(join(project,"lean-bridge.exports.json")),tree=model.sourceIdentity.sourceTreeSha256;
	const review=model.sourceIdentity.reviewedBindingIr,route=review?"reviewed":"ordinary";
	if(review)assert.equal(review.source,(await readFile(join(project,proof?"api.binding-ir.json":"reviewed.binding-ir.json"))).toString());
	assert.deepEqual([built.configurationSha256,model.bindingIrSha256,receipt.source.treeSha256],[sha256(canonicalJson(JSON.parse(cfg))),built.bindingIrSha256,tree]);
	assert.deepEqual(receipt.profiles,[{id: built.profile,bindingIrSha256: built.bindingIrSha256,runtimeIdentity: built.nativeRuntimeIdentity}]);
	assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
	assert.deepEqual([pkg.target,pkg.role,pkg.runtimeDelivery,pkg.requires],[targets[0],"component","embedded",[]]);
	for(const p of built.packages)
{
		assert.equal(p.compilerAccess,false);assert.deepEqual([p.name,p.version],[pkg.name,pkg.version]);
		assert.ok(pkg.artifacts.some(a=>a.path==="archives/"+p.archive&&a.bytes===p.bytes&&a.sha256===p.sha256));
}assert.equal(built.packages.length,pkg.artifacts.length);
	const observed={
		route
		, tree
		, binding: built.bindingIrSha256
		, model: sha256(modelBytes)
		, receipt: sha256(raw)
		, runtime: built.nativeRuntimeIdentity
		, config: sha256(cfg)
		, review: review?.sourceSha256??null
		, targets
		, cache
		, author: sha256(project)
		, output: sha256(out)};
	if(proof)
{assert.ok(n<2);observed.archives=pkg.artifacts;}
	await writeFile(join(dir,(proof?n++:route)+".json"),canonicalJson(observed),{flag: "wx"});
},true,language?"direct-proof-erasure-language-installed.test.mjs":managed?"direct-proof-erasure-managed-installed.test.mjs":"host-null-managed-installed.mjs");

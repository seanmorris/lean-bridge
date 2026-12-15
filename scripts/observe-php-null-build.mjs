/** @file Observe the actual compiled target in the original PHP acceptance without changing its caller or runtime. */
import assert from "node:assert/strict";
import {basename,join} from "node:path";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
const profile=process.env.LEAN_BRIDGE_NULL_PROFILE,dir=process.env.LEAN_BRIDGE_PHP_NULL_CAPTURES,wasm=profile==="php-wasm";
assert.ok(dir&&["php-native","php-wasm"].includes(profile));
observeOracleBuilds(process.cwd(),async(built,original,actual)=>{
	const author=await realpath(actual.projectRoot),out=await realpath(actual.outputRoot),config=await readFile(join(author,"lean-bridge.exports.json"));
	assert.deepEqual(actual,{...original,cache: {policy: "off",directory: null}});assert.deepEqual(actual.targets,[profile]);
	const raw=await readFile(join(out,"package-set-receipt.json")),receipt=JSON.parse(raw),m=await readFile(join(out,wasm?"php-wasm":"native","component/model.json")),model=JSON.parse(m);
	assert.deepEqual([built.output,built.targets,built.configurationSha256],[out,[profile],sha256(canonicalJson(JSON.parse(config)))]);
	if(wasm)assert.equal(built.source.treeSha256,receipt.source.treeSha256);else assert.equal(built.project,author);
	const {sourceTreeSha256: tree,reviewedBindingIr: review}=model.sourceIdentity,route=review?"reviewed-ir":"ordinary-source";
	if(review)assert.deepEqual([review.source,review.sourceSha256],[(await readFile(join(author,"reviewed.binding-ir.json"))).toString(),sha256(review.source)]);
	assert.deepEqual([receipt.source.treeSha256,built.bindingIrSha256,built.reviewedBindingIrSha256??null],[tree,model.bindingIrSha256,review?.semanticSha256??null]);
	const runtime=wasm?built.runtimeIdentity:built.nativeRuntimeIdentity;
	assert.deepEqual(receipt.profiles,[{id: built.profile,bindingIrSha256: built.bindingIrSha256,runtimeIdentity: runtime}]);
	const archives=receipt.packages.flatMap(p=>p.artifacts.map(a=>[p.name,p.version,basename(a.path),a.bytes,a.sha256]));
	assert.deepEqual(built.packages.map(p=>[p.name,p.version,p.archive,p.bytes,p.sha256]).sort(),archives.sort());
	const capture={
		profile
		, route
		, tree
		, config: sha256(config)
		, review: review?.sourceSha256??null
		, binding: built.bindingIrSha256
		, model: sha256(m)
		, receipt: sha256(raw)
		, runtime
		, targets: actual.targets
		, cache: actual.cache
		, author: sha256(author)
		, output: sha256(out)};
	await writeFile(join(dir,route+".json"),canonicalJson(capture),{flag: "wx"});
},true,wasm?"php-wasm-host-null.test.mjs":"php-host-null.test.mjs");

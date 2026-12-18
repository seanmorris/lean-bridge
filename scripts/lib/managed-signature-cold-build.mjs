/** @file Record the cold compiler invocation before removing its author and build directory. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
/**
 * Resolve the expected signature product from the build flags.
 *
 * @param flags - Build options selecting the product revision.
 */
export function managedSignatureRevision(flags)
{
	assert.deepEqual(flags,flags.length?["--repair"]:[]);return flags.length?workshopPackageProduct:corpusCandidate;
}
/**
 * Capture the fresh managed build and match its project, model and targets.
 *
 * @param options - Client execution and installation settings.
 * @param built - Output from the completed package build.
 * @param product - Immutable product revision under test.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param modelBytes - Original serialized binding model.
 * @param tree - Expected source tree digest.
 * @param expectedTargets - Package targets requested for the current build.
 */
export async function managedSignatureColdBuild(options,built,product,route,pass,modelBytes,tree,expectedTargets=["maven","nuget"])
{
	assert.equal(product,workshopPackageProduct);assert.ok(["first","second"].includes(pass));
	const {projectRoot,outputRoot,cache,targets}=options,author=await realpath(projectRoot),output=await realpath(outputRoot),m=JSON.parse(modelBytes);
	assert.ok([["maven"],["nuget"],["maven","nuget"],["maven","nuget","php-native"],["nuget","php-native"],["php-native"],["c","php-native"],["cargo","nuget","php-native","rubygems"],["cargo","pypi","rubygems"]].some(t=>JSON.stringify(t)===JSON.stringify(expectedTargets)));
	assert.deepEqual(cache,{policy: "off",directory: null});assert.deepEqual(targets,expectedTargets);
	assert.deepEqual([built.project,built.output,built.targets,built.profile],[author,output,targets,"native-library-v1"]);assert.notEqual(author,output);
	const raw=await readFile(join(output,"package-set-receipt.json")),r=JSON.parse(raw),cfg=await readFile(join(author,"lean-bridge.exports.json"));
	assert.equal(r.source.treeSha256,tree);assert.equal(m.sourceIdentity.sourceTreeSha256,tree);assert.equal(m.bindingIrSha256,built.bindingIrSha256);
	assert.equal(built.configurationSha256,sha256(canonicalJson(JSON.parse(cfg))));
	assert.deepEqual(r.profiles,[{id: built.profile,bindingIrSha256: built.bindingIrSha256,runtimeIdentity: built.nativeRuntimeIdentity}]);
	assert.deepEqual(r.packages.map(p=>p.target).sort(),targets);
	const archives={};for(const p of r.packages)
	{
		assert.deepEqual([p.role,p.runtimeDelivery,p.requires,p.runtimeIdentity],["component","embedded",[],built.nativeRuntimeIdentity]);
		for(const a of p.artifacts)
		{const observed=built.packages.filter(v=>"archives/"+v.archive===a.path);assert.equal(observed.length,1);const [v]=observed;
			assert.deepEqual([v.name,v.version,v.bytes,v.sha256,v.compilerAccess],[p.name,p.version,a.bytes,a.sha256,false]);}
		archives[p.target]=p.artifacts;
	}
	assert.equal(built.packages.length,Object.values(archives).flat().length);
	const review=m.sourceIdentity.reviewedBindingIr?.sourceSha256??null;
	if(route.startsWith("reviewed"))assert.match(review,/^[a-f0-9]{64}$/u);else assert.equal(review,null);
	return {
		product
		, route
		, pass
		, tree
		, author: sha256(author)
		, output: sha256(output)
		, cache
		, targets
		, config: sha256(cfg)
		, binding: built.bindingIrSha256
		, model: sha256(modelBytes)
		, review,runtime: built.nativeRuntimeIdentity,receipt: sha256(raw),archives};
}

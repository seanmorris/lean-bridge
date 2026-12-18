/** @file Authenticate the cache-disabled compiler calls for multi-ecosystem specialization releases. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const groups={portable: ["cargo","pypi","rubygems"],managed: ["maven","nuget"]};
export const repairedSpecializationVerifier="0498f202e2e6421968deeed7db480a339f0a4d64";
const hash=v=>sha256(canonicalJson(v));
/**
 * Record the specialization build and its package identity.
 *
 * @param options - Specialization build outputs and package metadata.
 * @param options.options - Configuration for this trial.
 * @param options.built - Output from the completed package build.
 * @param options.config - Original author and consumer configuration.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.pass - First or second isolated build.
 * @param options.cohort - Specialization group under test.
 * @param options.receipt - Authenticated package receipt.
 * @param options.identity - Expected producer and application identity.
 * @param options.model - Binding model emitted for this route.
 */
export async function observeSpecializationBuild({options,built,config,route,pass,cohort,receipt,identity,model})
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot);
	assert.deepEqual([built.project,built.output,built.targets,built.profile],[author,output,options.targets,"native-library-v1"]);
	const targets=groups[cohort];assert.deepEqual([...built.targets].sort(),targets);
	assert.deepEqual(built.projections.map(p=>p.ecosystem).sort(),targets);
	assert.deepEqual(built.packages,built.projections.flatMap(p=>p.packages));
	const configBytes=await readFile(join(author,"lean-bridge.exports.json"));
	assert.deepEqual([sha256(configBytes),built.configurationSha256],[config.sourceSha256,config.sha256]);
	const reviewed=route==="reviewed-ir",cfg=JSON.parse(configBytes);
	assert.equal(Object.hasOwn(cfg,"specializations"),!reviewed);assert.equal(Object.hasOwn(cfg,"exports"),!reviewed);
	const review=reviewed?await readFile(join(author,"api.binding-ir.json")):null;
	assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,review?.toString()??null);
	assert.deepEqual(receipt.profiles,[{id: built.profile,bindingIrSha256: built.bindingIrSha256,runtimeIdentity: built.nativeRuntimeIdentity}]);
	assert.equal(built.bindingIrSha256,identity.binding);
	for(const pkg of receipt.packages)
	{
		const p=built.projections.find(x=>x.ecosystem===pkg.target);assert.equal(p.runtimeIdentity,built.nativeRuntimeIdentity);
		assert.deepEqual([pkg.role,pkg.runtimeDelivery,pkg.requires],["component","embedded",[]]);
		const artifacts=p.packages.map(a=>{
			assert.deepEqual([a.name,a.version,a.compilerAccess],[pkg.name,pkg.version,false]);return {path: "archives/"+a.archive,bytes: a.bytes,sha256: a.sha256};
		});
		assert.deepEqual(artifacts.sort((a,b)=>a.path.localeCompare(b.path)),[...pkg.artifacts].sort((a,b)=>a.path.localeCompare(b.path)));
	}
	return {
		route
		, pass
		, author: sha256(author)
		, output: sha256(output)
		, cache: options.cache
		, targets
		, config: config.sourceSha256
		, configuration: config.sha256
		, review: review?sha256(review):null
		, runtime: built.nativeRuntimeIdentity
		, identity: hash(identity)};
}

/**
 * Verify the specialization builds for the selected cohort.
 *
 * @param cohort - Specialization group under test.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param captures - Build captures from the isolated compiler runs.
 * @param identity - Expected producer and application identity.
 * @param expected - Expected release or application observations.
 */
export function checkSpecializationBuilds(cohort,route,captures,identity,expected)
{
	assert.ok(Object.hasOwn(groups,cohort));assert.ok(["ordinary-source","reviewed-ir"].includes(route));const roots=new Set();
	assert.deepEqual(captures.map(c=>c.pass),["first","second"]);
	for(const c of captures)
	{
		assert.deepEqual([c.route,c.cache,c.targets,c.identity],[route,{policy: "off",directory: null},groups[cohort],hash(identity)]);
		assert.deepEqual([c.config,c.configuration,c.runtime,c.review],[expected.config,expected.configuration,expected.runtime,expected.review]);
		for(const s of [c.config,c.configuration,c.runtime,...(route==="reviewed-ir"?[c.review]:[])])assert.match(s,/^[0-9a-f]{64}$/u);
		if(route==="ordinary-source")assert.equal(c.review,null);
		for(const v of [c.author,c.output])
		{assert.match(v,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(v));roots.add(v);}
	}
	return [...roots];
}

/** @file Bind the two fresh Maven author builds to their published artifacts and original recursive fixture. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

/**
 * Load the original recursive JVM build control.
 */
export async function recursiveJvmControl()
{
	const bytes=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/jvm-recursive.json",import.meta.url));
	assert.equal(sha256(bytes),"db6e283d35ddd9c912464207bca420b15e4ac517a4f7c86572cff8f94d9968c2");return JSON.parse(bytes);
}
/**
 * Capture the recursive JVM compiler call.
 *
 * @param args - Arguments for the selected operation.
 */
export function observeRecursiveJvmBuild(args){return observeCanonicalMavenBuild(args,"structured","structured.binding-ir.json");}
/**
 * Record the Maven invocation and its author inputs.
 *
 * @param options - Isolated compiler invocation and Maven receipt.
 * @param options.pass - First or second isolated build.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.projectRoot - Directory of the isolated author project.
 * @param options.outputRoot - Destination for this independent release.
 * @param options.cache - Compiler cache configuration.
 * @param options.build - Completed compiler invocation.
 * @param options.config - Original author and consumer configuration.
 * @param options.receipt - Authenticated package receipt.
 * @param options.receiptSha256 - Required SHA-256 of the package receipt.
 * @param options.model - Binding model emitted for this route.
 * @param artifact - Published package or hosted upload under review.
 * @param reviewFile - File containing the reviewed binding input.
 */
export async function observeCanonicalMavenBuild({pass,route,projectRoot,outputRoot,cache,build,config,receipt,receiptSha256,model},artifact,reviewFile)
{
	assert.ok((artifact==="structured"&&reviewFile==="structured.binding-ir.json")||(artifact==="nestedcheckedrecords"&&reviewFile==="api.binding-ir.json"));
	const project=await realpath(projectRoot),output=await realpath(outputRoot),raw=await readFile(join(project,"lean-bridge.exports.json"));
	assert.deepEqual([build.project,build.output,build.targets,build.profile,build.backend,build.ecosystem],
		[project,output,["maven"],"native-library-v1","ordinary-jvm-v1","maven"]);
	assert.deepEqual([sha256(raw),build.configurationSha256],[config.sourceSha256,config.sha256]);
	assert.equal(Object.hasOwn(JSON.parse(raw),"exports"),route==="ordinary");
	assert.deepEqual([build.bindingIrSha256,build.nativeRuntimeIdentity,build.runtimeIdentity],[model.bindingIrSha256,receipt.profiles[0].runtimeIdentity,receipt.profiles[0].runtimeIdentity]);
	assert.deepEqual(receipt.profiles,[{id: build.profile,bindingIrSha256: build.bindingIrSha256,runtimeIdentity: build.runtimeIdentity}]);
	assert.deepEqual(receipt.source,{treeSha256: model.sourceIdentity.sourceTreeSha256});assert.equal(receipt.packages.length,1);
	const [pkg]=receipt.packages;assert.deepEqual([pkg.target,pkg.name,pkg.version,pkg.runtimeDelivery,pkg.requires],["maven","org.leanbridge:"+artifact,"1.0.0","embedded",[]]);
	assert.equal(build.packages.length,2);
	const archives={};for(const a of pkg.artifacts)
	{
		const name=basename(a.path),matches=build.packages.filter(p=>p.archive===name);
		assert.deepEqual(matches,[{archive: name,name: pkg.name,version: pkg.version,bytes: a.bytes,sha256: a.sha256,compilerAccess: false}]);
		archives[name]=a.sha256;
	}
	const review=route==="reviewed"?await readFile(join(project,reviewFile)):null;
	assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,review?.toString()??null);
	assert.deepEqual(build.reviewedBindingIrSha256??null,model.sourceIdentity.reviewedBindingIr?.semanticSha256??null);
	assert.equal(sha256(await readFile(join(output,"package-set-receipt.json"))),receiptSha256);
	return {
		pass
		, route
		, author: sha256(project)
		, output: sha256(output)
		, cache
		, config: sha256(raw)
		, review: review?sha256(review):null
		, tree: receipt.source.treeSha256
		, binding: build.bindingIrSha256
		, runtime: build.runtimeIdentity
		, receipt: receiptSha256
		, archives};
}
/**
 * Compare recursive JVM builds with the original control.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param row - Recorded observations for one author route.
 * @param control - Original installation results used as the comparison baseline.
 * @param config - Original author and consumer configuration.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkRecursiveJvmBuilds(captures,row,control,config,roots=new Set())
{
	assert.deepEqual(captures.map(b=>b.pass),["first","second"]);
	const expected=control.routes.find(r=>r.route===row.route);assert.ok(expected);
	assert.deepEqual([row.tree,row.binding],[expected.tree,expected.binding]);
	for(const b of captures)
	{
		assert.deepEqual([b.route,b.tree,b.binding,b.runtime,b.receipt,b.review,b.config,b.cache,b.archives],
			[row.route,row.tree,row.binding,row.runtime,row.receipt,row.route==="reviewed"?control.reviewSha:null,sha256(canonicalJson(config)),{policy: "off",directory: null},{"structured-1.0.0.jar": row.archive,"structured-1.0.0.pom": row.pom}]);
		for(const root of [b.author,b.output])
		{assert.match(root,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(root),"reused JVM build directory");roots.add(root);}
	}
}

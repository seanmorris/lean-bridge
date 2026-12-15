/** @file Record the real compiler call that produced each recursive Composer handoff and match the two cold passes. */
import assert from "node:assert/strict";
import {lstat,readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeRecursiveCallableExports as exportsList,nativeRecursiveCallableArities as arities} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {recursivePortableReview} from "./candidate-portable-recursive.mjs";
const routes=["ordinary-source","reviewed-ir"],trees=["d3c8485eed8e8973a2074baf29e8d1e2e1100fb7e22428b0586b9da1318cb2d5","8c3b24d6282fb615d8c35703ed60dd2b52c7c3e93e2f529e8ac91908f5551093"];
const cfg=i=>({schemaVersion: 1,modules: ["Structured"],targets: {"php-native": {name: "lean-bridge/structured",version: "1.0.0"}},...i?{}:{exports: exportsList,arities}});
/**
 * Read the original recursive PHP builds.
 */
export async function originalPhpRecursive()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/php-recursive.json",import.meta.url));
	assert.equal(sha256(raw),"3498fb0a0a740f7ecc7927e46b9b90b3820223694c4e6326aa10cc119c6a215e");return JSON.parse(raw);
}
/**
 * Stage the recursive PHP compiler in an isolated directory.
 *
 * @param scratch - Temporary workspace for the replay.
 */
export async function stagePhpRecursiveCompiler(scratch)
{
	const path=join(scratch,"tests/helpers/php-recursive-callable-acceptance.mjs");assert.ok((await lstat(path)).isFile());
	const src=await readFile(path,"utf8");assert.equal(sha256(src),"4018312a4696d1cdabec20843e9c91d60beecc60b182e0007b8584b244705481");
	const call="await buildCanonicalProject({ projectRoot, outputRoot, targets: ['php-native'], environment })";
	assert.equal(src.split(call).length,2);await writeFile(path,"import {observeComposerCompiler} from "+JSON.stringify(import.meta.url)+";\n"
		+src.replace(call,"await observeComposerCompiler(buildCanonicalProject,{ projectRoot, outputRoot, targets: ['php-native'], environment },reviewed)"));
}
/**
 * Capture the recursive Composer package build.
 *
 * @param build - Compiler output under review.
 * @param options - Inputs and settings for the selected operation.
 * @param reviewed - Reviewed binding selection for the author project.
 */
export async function observeComposerCompiler(build,options,reviewed)
{
	assert.equal(typeof reviewed,"boolean");const i=+reviewed,route=routes[i],cache={policy: "off",directory: null};
	const project=await realpath(options.projectRoot),cfgBytes=await readFile(join(project,"lean-bridge.exports.json"));
	assert.equal(cfgBytes.toString(),canonicalJson(cfg(i)));const review=reviewed?sha256(await readFile(join(project,"structured.binding-ir.json"))):null;
	if(reviewed)assert.equal(review,recursivePortableReview);
	const b=await build({...options,cache}),output=await realpath(options.outputRoot);
	assert.deepEqual([b.project,b.output,b.profile,b.ecosystem,b.backend,b.targets],[project,output,"native-library-v1","php-native","ordinary-php-cli-ffi-v1",["php-native"]]);
	const modelBytes=await readFile(join(output,"native/component/model.json")),m=JSON.parse(modelBytes);
	assert.deepEqual([m.sourceIdentity.sourceTreeSha256,m.sourceIdentity.reviewedBindingIr?.sourceSha256??null,m.bindingIrSha256],[trees[i],review,b.bindingIrSha256]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
	assert.deepEqual(receipt.source,{treeSha256: trees[i]});assert.equal(b.nativeRuntimeIdentity,b.runtimeIdentity);
	assert.deepEqual(receipt.profiles,[{id: b.profile,bindingIrSha256: b.bindingIrSha256,runtimeIdentity: b.runtimeIdentity}]);
	assert.equal(receipt.packages.length,1);const [p]=receipt.packages;assert.equal(p.artifacts.length,1);const [a]=p.artifacts;
	assert.deepEqual([p.target,p.ecosystem,p.name,p.version,p.role,p.runtimeDelivery,p.runtimeIdentity,p.requires],["php-native","composer","lean-bridge/structured","1.0.0","component","embedded",b.runtimeIdentity,[]]);
	assert.deepEqual(b.packages,[{archive: basename(a.path),name: p.name,version: p.version,bytes: a.bytes,sha256: a.sha256,compilerAccess: false}]);
	const row={route,author: sha256(project),output: sha256(output),cache,review,config: sha256(cfgBytes),tree: trees[i],binding: b.bindingIrSha256,runtime: b.runtimeIdentity,model: sha256(modelBytes),receipt: result.receiptSha256,archive: a.sha256};
	await writeFile(join(process.env.LEAN_BRIDGE_COMPOSER_RECURSIVE_CAPTURES,route+".json"),canonicalJson(row),{flag: "wx"});return b;
}
/**
 * Check the Composer compiler invocations against reported trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 */
export function checkRecursiveComposerCaptures(captures,rows)
{
	assert.deepEqual(captures.map(t=>t.pass),["first","second"]);assert.deepEqual(rows.map(r=>r.path),routes);const roots=new Set();
	for(const t of captures)
	{
		assert.deepEqual(t.builds.map(b=>b.route),routes);
		for(const [i,b] of t.builds.entries())
		{
			const r=rows[i];assert.equal(r.tree,trees[i]);assert.deepEqual(b,{
				route: routes[i]
				, author: b.author
				, output: b.output
				, cache: {policy: "off",directory: null}
				, review: i?recursivePortableReview:null
				, config: sha256(canonicalJson(cfg(i)))
				, tree: r.tree
				, binding: r.binding
				, runtime: r.runtime
				, model: r.model
				, receipt: r.receipt
				, archive: r.archive.sha256});
			for(const key of [b.author,b.output])
			{assert.match(key,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(key),"compiler root reused");roots.add(key);}
		}
	}assert.equal(roots.size,8);
}

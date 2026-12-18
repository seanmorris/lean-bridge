/** @file Observe the real wasm32 compiler result for ordinary and separately reviewed recursive-callable authors. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {recursivePortableReview} from "./candidate-portable-recursive.mjs";
const routes=["ordinary-source","reviewed-ir"],hash=v=>sha256(canonicalJson(v));
/**
 * Read the recursive PHP-Wasm control.
 */
export async function zendRecursiveControl()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/zend-recursive.json",import.meta.url));
	assert.equal(sha256(raw),"6ab552286a4e2685d6e73af1f297aeaed878611d94971d739b9d814755cf319e");return JSON.parse(raw);
}
/**
 * Instrument the pinned recursive fixture to capture its build.
 *
 * @param bytes - Original recursive fixture bytes.
 */
export function observedZendRecursiveFixture(bytes)
{
	assert.equal(sha256(bytes),"5a268604f6b4f1967283ffeb6d7cda10dec0e463d9fa2551085a3a300c665529");
	const s=bytes.toString(),call='await buildCanonicalProject({ projectRoot, outputRoot, targets: ["php-wasm"], environment })';
	assert.equal(s.split(call).length,2);
	return 'import {readExportConfiguration as readAuthorConfig} from "../../src/analyze/export-configuration.mjs";\nimport {observeRecursiveZendBuild} from '+JSON.stringify(import.meta.url)+';\n'+s.replace(call,'await observeRecursiveZendBuild(buildCanonicalProject,{ projectRoot, outputRoot, targets: ["php-wasm"], environment },reviewed,readAuthorConfig)');
}
/**
 * Capture the recursive PHP-Wasm build and author selection.
 *
 * @param build - Compiler output under review.
 * @param options - Inputs and settings for the selected operation.
 * @param reviewed - Reviewed binding selection for the author project.
 * @param readAuthorConfig - Read the export configuration used for the build.
 */
export async function observeRecursiveZendBuild(build,options,reviewed,readAuthorConfig)
{
	const project=await realpath(options.projectRoot),cfg=await readFile(join(project,"lean-bridge.exports.json"));
	const config=await readAuthorConfig(project);assert.equal(sha256(cfg),config.sourceSha256);
	assert.equal(Object.hasOwn(JSON.parse(cfg),"exports"),!reviewed);
	const review=reviewed?sha256(await readFile(join(project,"reviewed.binding-ir.json"))):null;
	if(reviewed)assert.equal(review,recursivePortableReview);
	const cache={policy: "off",directory: null},b=await build({...options,cache}),output=await realpath(options.outputRoot);
	const raw=await readFile(join(output,"package-set-receipt.json")),receipt=JSON.parse(raw);
	assert.deepEqual([b.output,b.targets,b.profile,b.configurationSha256,b.source.treeSha256],[output,["php-wasm"],"php-wasm-copied-v1",config.sha256,receipt.source.treeSha256]);
	assert.deepEqual(receipt.profiles,[{id: b.profile,bindingIrSha256: b.bindingIrSha256,runtimeIdentity: b.runtimeIdentity}]);
	const packs=Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.role,{name: p.name,version: p.version,archive: p.artifacts[0]}];}));
	assert.deepEqual(Object.keys(packs).sort(),["api","component","runtime"]);assert.equal(b.packages.length,3);
	for(const p of b.packages)assert.deepEqual(packs[p.role],{name: p.name,version: p.version,archive: {path: p.path,bytes: p.bytes,sha256: p.sha256}});
	const route=routes[+reviewed],row={route,author: sha256(project),output: sha256(output),cache,review,config: sha256(cfg),tree: b.source.treeSha256,binding: b.bindingIrSha256,runtime: b.runtimeIdentity,receipt: sha256(raw),packs};
	await writeFile(join(process.env.LEAN_BRIDGE_ZEND_RECURSIVE_CAPTURES,route+".json"),canonicalJson(row),{flag: "wx"});return b;
}
/**
 * Verify the recursive PHP-Wasm build captures against their trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 */
export function checkRecursiveZendBuilds(captures,rows)
{
	assert.deepEqual(captures.map(t=>t.pass),["first","second"]);assert.deepEqual(rows.map(r=>r.path),routes);const roots=new Set();
	for(const t of captures)
	{
		assert.deepEqual(t.builds.map(b=>b.route),routes);
		for(const [i,b] of t.builds.entries())
		{
			const r=rows[i],packs=Object.fromEntries(Object.entries(r.packages).map(([k,{name,version,archive}])=>[k,{name,version,archive}]));
			assert.deepEqual([b.cache,b.tree,b.binding,b.runtime,b.receipt,b.packs,b.review],[{policy: "off",directory: null},r.tree,r.binding,r.runtime,r.receipt,packs,i?recursivePortableReview:null]);
			for(const h of [b.author,b.output])
			{assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(h));roots.add(h);}
			assert.match(b.config,/^[a-f0-9]{64}$/u);
		}
	}
	assert.notEqual(captures[0].builds[0].config,captures[0].builds[1].config);assert.deepEqual(captures[0].builds.map(v=>v.config),captures[1].builds.map(v=>v.config));
	return hash(captures);
}

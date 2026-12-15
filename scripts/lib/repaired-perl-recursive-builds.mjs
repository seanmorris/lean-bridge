/** @file Observe the canonical CPAN compiler in the existing recursive acceptance fixture. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeRecursiveCallableExports as exports,nativeRecursiveCallableArities as arities} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {recursivePortableReview} from "./candidate-portable-recursive.mjs";
const routes=["ordinary-source","reviewed-ir"],trees=["5fa1bebe58e297868ab716c7e4798a1e16b2f610325fd96aff9c69c94af1082e","f8b193234ec29c41cf17f68310226708b5d43aaf8425a5e5f2818248ada6f1b0"];
const config=i=>({schemaVersion: 1,modules: ["Structured"],targets: {cpan: {module: "LeanBridge::Recursive",version: "1.000"}},...i?{}:{exports,arities}});
// The package set identifies the native runtime; the CPAN archive also identifies its Perl binding sources.
const sources=Object.fromEntries(["Runtime.xs","runtime.h","host-domain.h","host-domain.inc","Runtime.pm","Platform.pm","OwnedAssets.pm"]
	.map(n=>[n,sha256(readFileSync(new URL("../../src/backends/perl/"+n,import.meta.url)))]));
assert.equal(sha256(canonicalJson(sources)),"db329755972e41d1339e7ce21b183cfc8c4535064d1a3c27ce3b94bb0dc45ce4");
/**
 * Identify the recursive Perl bindings for a native runtime.
 *
 * @param nativeRuntimeIdentity - Identity of the selected native runtime.
 */
export const recursivePerlBindingIdentity=nativeRuntimeIdentity=>sha256(canonicalJson({schemaVersion: 1,nativeRuntimeIdentity,sources}));
/**
 * Stage the recursive Perl compiler in an isolated directory.
 *
 * @param scratch - Temporary workspace for the replay.
 */
export async function stageRecursivePerlCompiler(scratch)
{
	const file=join(scratch,"tests/helpers/perl-recursive-callable-acceptance.mjs"),raw=await readFile(file);
	assert.equal(sha256(raw),"c390ed5a46deec0190b9989d94bd7fa20652d0741901912d8ae6880b3f443746");
	const original=raw.toString(),start="await buildCanonicalProject({ projectRoot, outputRoot",end="event.message ?? event.phase) }).catch(error";
	assert.equal(original.split(start).length,2);assert.equal(original.split(end).length,2);
	await writeFile(file,"import {observeRecursivePerlCompiler} from "+JSON.stringify(import.meta.url)+";\n"
		+original.replace(start,"await observeRecursivePerlCompiler(buildCanonicalProject,{ projectRoot, outputRoot").replace(end,"event.message ?? event.phase) },path).catch(error"));
}
/**
 * Record the recursive Perl build and its invocation.
 *
 * @param build - Compiler output under review.
 * @param options - Build options for the selected project.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function observeRecursivePerlCompiler(build,options,route)
{
	const i=routes.indexOf(route);assert.ok(i>=0);assert.deepEqual(options.targets,["cpan"]);const cache={policy: "off",directory: null},author=await realpath(options.projectRoot);
	const raw=await readFile(join(author,"lean-bridge.exports.json"));assert.equal(raw.toString(),canonicalJson(config(i)));
	const review=i?sha256(await readFile(join(author,"structured.binding-ir.json"))):null;assert.equal(review,i?recursivePortableReview:null);
	const b=await build({...options,cache}),output=await realpath(options.outputRoot);assert.notEqual(author,output);
	assert.deepEqual([b.project,b.output,b.profile,b.ecosystem,b.backend,b.targets],[author,output,"native-library-v1","cpan","perl",["cpan"]]);
	const m=await readFile(join(output,"native/component/model.json")),model=JSON.parse(m);
	const {receipt: r,result}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
	assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null,model.bindingIrSha256,r.source],
		[trees[i],review,b.bindingIrSha256,{treeSha256: trees[i]}]);
	assert.deepEqual(r.profiles,[{id: b.profile,bindingIrSha256: b.bindingIrSha256,runtimeIdentity: b.nativeRuntimeIdentity}]);
	assert.equal(b.packages.length,2);assert.deepEqual(r.packages.map(p=>p.role).sort(),["component","runtime"]);
	const packs={};for(const p of r.packages)
	{
		const [a]=p.artifacts;assert.equal(p.artifacts.length,1);const found=b.packages.filter(x=>x.archive===basename(a.path));assert.equal(found.length,1);
		const [k]=found;assert.deepEqual([p.ecosystem,p.target,k.ecosystem,k.backend,k.archive,k.sha256,k.runtimeIdentity,k.compilerAccess],
			["cpan","cpan","cpan","perl",p.name+"-"+p.version+".tar.gz",a.sha256,recursivePerlBindingIdentity(p.runtimeIdentity),false]);
		assert.equal(k.runtimeIdentity,b.runtimeIdentity);assert.equal(p.runtimeIdentity,b.nativeRuntimeIdentity);
		assert.equal(k.abiVariants.length,4);assert.equal(new Set(k.abiVariants).size,4);
		packs[p.role]={name: p.name,version: p.version,archive: a,abis: [...k.abiVariants].sort()};
	}
	assert.deepEqual(packs.component.abis,packs.runtime.abis);assert.equal(b.runtimeIdentity,recursivePerlBindingIdentity(b.nativeRuntimeIdentity));
	const c={
		route
		, author: sha256(author)
		, output: sha256(output)
		, cache
		, targets: b.targets
		, tree: trees[i]
		, config: sha256(raw)
		, review
		, model: sha256(m)
		, binding: b.bindingIrSha256
		, native: b.nativeRuntimeIdentity
		, cpan: b.runtimeIdentity
		, receipt: result.receiptSha256
		, packs};
	await writeFile(join(process.env.LEAN_BRIDGE_PERL_RECURSIVE_CAPTURES,route+".json"),canonicalJson(c),{flag: "wx"});return b;
}
/**
 * Match the recursive Perl compiler captures to the reported trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 */
export function checkRecursivePerlCaptures(captures,rows)
{
	assert.deepEqual(rows.map(r=>r.path),routes);assert.deepEqual(captures.map(p=>p.pass),["first","second"]);const roots=new Set();
	for(const p of captures)
	{
		assert.deepEqual(p.builds.map(c=>c.route),routes);
		for(const [i,r] of rows.entries())
		{
			const c=p.builds[i],abis=[...new Set(r.installs.map(s=>s.abi))].sort();assert.equal(abis.length,4);
			const packs=Object.fromEntries(["component","runtime"].map(role=>{const {name,version,archive,runtime}=r.packages[role];assert.equal(runtime,r.packages.component.runtime);return [role,{name,version,archive,abis}];}));
			assert.match(c.native,/^[a-f0-9]{64}$/u);assert.deepEqual(c,{
				route: r.path
				, author: c.author
				, output: c.output
				, cache: {policy: "off",directory: null}
				, targets: ["cpan"]
				, tree: trees[i]
				, config: sha256(canonicalJson(config(i)))
				, review: i?recursivePortableReview:null
				, model: r.model
				, binding: r.binding
				, native: r.packages.component.runtime
				, cpan: recursivePerlBindingIdentity(r.packages.component.runtime)
				, receipt: r.receipt
				, packs});
			assert.equal(r.tree,c.tree);for(const k of [c.author,c.output])
			{assert.match(k,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(k));roots.add(k);}
		}
	}
	for(const [i,c] of captures[0].builds.entries())assert.equal(c.native,captures[1].builds[i].native);
	assert.equal(roots.size,8);
}

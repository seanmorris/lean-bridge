/** @file Verify the recursive Perl package builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile,mkdir,mkdtemp,copyFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeRecursiveCallableExports as exports,nativeRecursiveCallableArities as arities} from "./helpers/native-recursive-callable-fixture.mjs";
import {recursivePortableReview} from "../scripts/lib/candidate-portable-recursive.mjs";
import {stageRecursivePerlCompiler,checkRecursivePerlCaptures,recursivePerlBindingIdentity} from "../scripts/lib/repaired-perl-recursive-builds.mjs";
import {perlRecursiveHistoryPin} from "../scripts/lib/repaired-perl-recursive-inputs.mjs";
test("the recursive CPAN distributions identify the native payload separately from their XS binding",()=>{
	// Both manifests in the original ordinary-source handoff, upload 16257919537.
	assert.equal(recursivePerlBindingIdentity("f420bc0a5bd5720490e06c3acbb5ab1dd7823169edebe7d0a982fd576129c3a2"),"c7937548f954743cfc5491cb4024bd95939cefbe6335168ddd20c72b09eb50ac");
});
test("the Perl observer preserves the pinned acceptance test, original compiler arguments and progress callback",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-perl-observer-test-"));t.after(()=>rm(dir,{recursive: true,force: true}));
	const base=join(dir,"tests/helpers"),name="perl-recursive-callable-acceptance.mjs";await mkdir(base,{recursive: true});await copyFile(new URL("./helpers/"+name,import.meta.url),join(base,name));
	await stageRecursivePerlCompiler(dir);const file=join(base,name),s=await readFile(file,"utf8");execFileSync(process.execPath,["--check",file]);
	assert.ok(s.includes('targets: ["cpan"], environment'));assert.ok(s.includes("onProgress: event => diagnostic(event.message ?? event.phase) },path)"));await assert.rejects(stageRecursivePerlCompiler(dir));
});
test("each clean CPAN build must own both four-ABI packages and the route's actual formal model",async()=>{
	const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-recursive.json",import.meta.url));assert.equal(sha256(raw),perlRecursiveHistoryPin);
	const rows=JSON.parse(raw).rows,passes=["first","second"].map(pass=>({pass
	, builds: rows.map((r,i)=>{
		const cfg={schemaVersion: 1,modules: ["Structured"],targets: {cpan: {module: "LeanBridge::Recursive",version: "1.000"}},...i?{}:{exports,arities}};
		const abis=[...new Set(r.installs.map(s=>s.abi))].sort(),packs=Object.fromEntries(Object.entries(r.packages).map(([role,{name,version,archive}])=>[role,{name,version,archive,abis}]));
		return {
			route: r.path
			, author: sha256(pass+r.path+"src")
			, output: sha256(pass+r.path+"out")
			, cache: {policy: "off",directory: null}
			, targets: ["cpan"]
			, tree: r.tree
			, config: sha256(canonicalJson(cfg))
			, review: i?recursivePortableReview:null
			, model: r.model
			, binding: r.binding
			, native: r.packages.runtime.runtime
			, cpan: recursivePerlBindingIdentity(r.packages.runtime.runtime)
			, receipt: r.receipt
			, packs};
	})}));
	const check=x=>checkRecursivePerlCaptures(x,rows);check(passes);
	for(const edit of [
		x=>x[1].builds.reverse()
		, x=>x[0].builds[1].review=null
		, x=>x[1].builds[0].output=x[0].builds[0].output

		, x=>x[1].builds[0].packs.runtime.abis.pop()
		, x=>x[1].builds[0].packs.component.archive=x[0].builds[1].packs.component.archive
		, x=>x[1].builds[0].cache.policy="read"
		, x=>x[0].builds[0].cpan=x[0].builds[0].native
		, x=>x[0].builds[0].native=x[0].builds[0].cpan]){
		const bad=structuredClone(passes);edit(bad);assert.throws(()=>check(bad));
		}
});

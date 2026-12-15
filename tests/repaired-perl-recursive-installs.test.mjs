/** @file Check recursive values in installed Perl applications. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkNamedRecursivePerl,recursivePerlInstallControlPin,namedRecursivePerlPositions,readRecursivePerlBuilds,installedRecursivePerl} from "../scripts/lib/repaired-perl-recursive-installs.mjs";
const data=p=>readFile(new URL("../docs/evidence/"+p,import.meta.url)),hash=x=>sha256(canonicalJson(x));
const old=JSON.parse(await data("candidate-226b7fe8/perl-recursive.json")),raw=await data("package-repair-f3376a0/perl-recursive-install-control.json"),control=JSON.parse(raw);
test("only 12 distinct recursive and alias slots qualify from all 16 repaired installations",async()=>{
	const bytes=f=>data("package-repair-f3376a0/"+f),ids=await installedRecursivePerl(bytes,new Set());
	assert.equal(new Set(ids).size,12);await assert.rejects(installedRecursivePerl(bytes,new Set([ids[1]])),/already credited/u);
	const build=readRecursivePerlBuilds(await bytes("perl-recursive-builds.json"),old),after=JSON.parse(await bytes("perl-recursive-installs.json"));
	for(const edit of [r=>r.calls.pop(),r=>r.calls[0].rows[1].traces.component.operation="prebuilt-xs",r=>r.calls[1].rows[0].relocated.result.checks--,r=>r.resolution.requested.push("LeanBridge::Runtime")])
{
		const changed=structuredClone(after);edit(changed.routes[1]);assert.throws(()=>namedRecursivePerlPositions(old,control,build,changed,new Set()));
}
});
test("the repaired original CPAN upload authenticates both trials but cannot stand in for an independent reinstall",async()=>{
	const b=await data("package-repair-f3376a0/perl-recursive-builds.json"),r=readRecursivePerlBuilds(b,old);
	assert.equal(r.rows.length,2);assert.deepEqual(r.rows.map(x=>x.installs.length),[8,8]);
	assert.throws(()=>readRecursivePerlBuilds(Buffer.concat([b,Buffer.from("\n")]),old));
	assert.throws(()=>namedRecursivePerlPositions(old,control,r,control,new Set()));
});
test("the original caller ran installed and relocated on two routes, four Perl ABIs and two XS modes",()=>{
	assert.equal(sha256(raw),recursivePerlInstallControlPin);checkNamedRecursivePerl(old,control);
	assert.throws(()=>namedRecursivePerlPositions(old,control,old,control,new Set()));
});
test("a complete-looking CPAN report cannot omit an ABI, substitute the runtime, skip XS or lose a nested callback",()=>{
	for(const mutation of [
		r=>r.calls.pop()
		, r=>r.calls[0].rows.pop()
		, r=>r.resolution.requested.push("LeanBridge::Runtime")

		, r=>r.resolution.installed.reverse()
		, r=>r.calls[0].rows[0].traces.runtime.prebuilt=r.calls[1].rows[0].traces.runtime.prebuilt
		, r=>r.calls[0].rows[1].traces.component.operation="prebuilt-xs"
		, r=>r.calls[0].rows[1].traces.runtime.manifest="1".repeat(64)
		, r=>r.calls[0].rows[0].installed.result.identities=2
		, r=>r.calls[0].rows[1].relocated.result.checks--
		, r=>delete r.calls[0].rows[1].installed.modules["LeanBridge/Recursive.pm"]
		, r=>r.source.caller="2".repeat(64)]){
		const b=structuredClone(control),route=b.routes[0];mutation(route);
		for(const c of route.calls)
{c.sourcePin=hash(route.source);for(const m of c.rows)m.resolution=hash(route.resolution);}
		assert.throws(()=>checkNamedRecursivePerl(old,b),undefined,String(mutation));
		}
});

/** @file Verify ownership behavior through installed Perl packages. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {checkPerlOwnerInstalls} from "../scripts/lib/repaired-perl-owned-installs.mjs";
import {perlOwnerControlPin} from "../scripts/lib/repaired-perl-owned-inventory.mjs";
import {perlOwnerReference} from "../scripts/lib/repaired-perl-owned-records.mjs";
const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-owned-record-control.json",import.meta.url));
const control=JSON.parse(raw),{sites}=await perlOwnerReference(),check=v=>checkPerlOwnerInstalls(v,sites,corpusCandidate,perlOwnerControlPin),hash=v=>sha256(canonicalJson(v));
test("stock Perl owned-record applications reproduce all 32 install and relocation controls",()=>{
	assert.equal(sha256(raw),"4f70a93fb068d27bfc5229e4bad364c61f9cd14d5db08a500cefbde57553f319");check(control);
});
test("reject missing routes, changed dependencies, ABI substitutions, partial calls and relocation-only failures",()=>{
	const mutations=[
		r=>r.calls.pop()
		, r=>r.calls[0].rows.pop()
		, r=>r.source.packages[0].requires.splice(0)
		, r=>r.source.packages[1].runtimeIdentity="0".repeat(64)
		, r=>r.source.images["5.36.3-threaded"].elf="1".repeat(64)
		, r=>r.resolution.requested.push("LeanBridge::Runtime")
		, r=>r.resolution.installed.reverse()
		, r=>r.resolution.installer="2".repeat(64)
		, r=>r.calls[0].rows[0].interpreter.identity.useithreads="undef"
		, r=>r.calls[0].rows[0].traces.runtime.abi=r.calls[1].rows[0].traces.runtime.abi
		, r=>r.calls[0].rows[0].traces.component.xs="3".repeat(64)
		, r=>r.calls[0].rows[1].traces.component.operation="prebuilt-xs"
		, r=>r.calls[0].rows[0].installed.result.callback_calls=0
		, r=>r.calls[0].rows[1].relocated.result.transfer_rejection_preserved=false
		, r=>delete r.calls[0].rows[1].installed.modules["LeanBridge/Runtime.pm"]
	];
	for(const edit of mutations)
{
		const bad=structuredClone(control),route=bad.routes[0];edit(route);
		for(const c of route.calls)
{c.sourcePin=hash(route.source);for(const m of c.rows)m.resolution=hash(route.resolution);}
		assert.throws(()=>check(bad),undefined,String(edit));
}
	const missing=structuredClone(control);missing.routes.splice(1,1);assert.throws(()=>check(missing));
});

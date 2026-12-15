/** @file Check bounded integer evidence against actual Perl installations. */
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {checkStockPerlFin,installedStockPerlFin,qualifyStockPerlFin,stockPerlFinControlPin} from "../scripts/lib/stock-perl-fin-evidence.mjs";
import {originalPerlFinBuilds} from "../scripts/lib/repaired-perl-fin-builds.mjs";
test("the stock CPAN Fin install requests one module and checks real bounded replies on every ABI",async()=>{
	const old=await originalPerlFinBuilds(),raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-fin-stock-install-control.json",import.meta.url));
	assert.equal(sha256(raw),stockPerlFinControlPin);const r=JSON.parse(raw),check=x=>checkStockPerlFin(old,old,x);
	assert.deepEqual(check(r),old.positions);
	for(const edit of [
		v=>v.groups.pop()
		, v=>v.groups[0].runs.pop()
		, v=>v.groups[0].runs[1].abi=v.groups[0].runs[0].abi
		, v=>v.groups[0].runs[0].calls.pop()

		, v=>v.groups[0].runs[0].calls[0].resolution.requested.push("LeanBridge::Runtime")
		, v=>v.groups[1].runs[1].calls[1].row.locations.pop()
		, v=>v.groups[1].runs[2].calls[1].row.observations={}
		, v=>v.groups[0].runs[3].calls[0].row.traces.component.operation="generated-xs-only"]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>check(bad));
		}
});
test("only the two repaired author routes qualify; a hosted pass or reused control cannot replace an independent install",async()=>{
	const bytes=p=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+p,import.meta.url)),read=async p=>JSON.parse(await bytes(p));
	const old=await originalPerlFinBuilds(),named=await read("../successor-c601940/perl-fin-by-name-hosted.json"),control=await read("perl-fin-stock-install-control.json");
	const producer=await read("perl-fin-stock-producer.json"),installs=await read("perl-fin-stock-installs.json");
	assert.deepEqual(await installedStockPerlFin(bytes,new Set()),old.positions);
	const check=(p,i,existing=new Set())=>qualifyStockPerlFin(old,named,control,p,i,existing);
	assert.throws(()=>check(old,control));assert.throws(()=>check(producer,control));assert.throws(()=>check(producer,installs,new Set(old.positions)));
	for(const edit of [r=>r.groups[1]=r.groups[0],r=>r.groups[1].runs[2].calls.reverse(),r=>r.groups[0].runs[0].calls[0].row.traces.runtime.trace="0".repeat(64)])
{
		const bad=structuredClone(installs);edit(bad);assert.throws(()=>check(producer,bad));
}
});

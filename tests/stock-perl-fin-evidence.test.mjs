import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {checkStockPerlFin,stockPerlFinControlPin} from "../scripts/lib/stock-perl-fin-evidence.mjs";
import {originalPerlFinBuilds} from "../scripts/lib/repaired-perl-fin-builds.mjs";
test("the stock CPAN Fin install requests one module and checks real bounded replies on every ABI",async()=>{
	const old=await originalPerlFinBuilds(),raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-fin-stock-install-control.json",import.meta.url));
	assert.equal(sha256(raw),stockPerlFinControlPin);const r=JSON.parse(raw),check=x=>checkStockPerlFin(old,old,x);
	assert.deepEqual(check(r),old.positions);
	for(const edit of [v=>v.groups.pop(),v=>v.groups[0].runs.pop(),v=>v.groups[0].runs[1].abi=v.groups[0].runs[0].abi,v=>v.groups[0].runs[0].calls.pop(),
		v=>v.groups[0].runs[0].calls[0].resolution.requested.push("LeanBridge::Runtime"),v=>v.groups[1].runs[1].calls[1].row.locations.pop(),
		v=>v.groups[1].runs[2].calls[1].row.observations={},v=>v.groups[0].runs[3].calls[0].row.traces.component.operation="generated-xs-only"]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>check(bad));
	}
});

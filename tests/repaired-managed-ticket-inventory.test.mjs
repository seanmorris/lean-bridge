/** @file Refuse to attribute managed exchange coverage to stale packages or unrelocated callers. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {repairedManagedTicketPositions} from "../scripts/lib/repaired-managed-ticket-inventory.mjs";
test("96 managed Ticket cases require fresh witnesses for both author routes and the exact control archives",()=>{
	const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url)),prior=read("successor-c601940/managed-exchange-hosted.json"),control=read("package-repair-f3376a0/managed-ticket-install-controls.json"),r=JSON.parse(read("package-repair-f3376a0/managed-exchange.json"));
	const check=v=>repairedManagedTicketPositions(prior,control,v);
	assert.deepEqual(check(r),r.fields.positions);assert.equal(r.fields.positions.length,96);assert.throws(()=>check(JSON.parse(prior)));
	for(const change of [
		x=>{x.packed.reviewed.packages.maven.archive=x.log;}
		, x=>{x.fields.reports.php.rows.reviewed.facts["php-native"].runs.pop();}
		, x=>{delete x.fields.reports.dotnet.rows.ordinary.resolution;}
		, x=>{x.pins.ordinary.upload=x.pins.reviewed.upload;}
		, x=>{x.fields.positions.pop();}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
	}
});

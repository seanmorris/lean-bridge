/** @file Stock package selection, distinct live Tickets and relocated field programs must all agree. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkNamedPortableTickets} from "../scripts/lib/repaired-portable-ticket-installs.mjs";
import {repairedPortableTicketPositions} from "../scripts/lib/repaired-portable-ticket-inventory.mjs";
const read=f=>JSON.parse(readFileSync(new URL("../docs/evidence/"+f+".json",import.meta.url)));
test("the three portable package managers reproduced the earlier applications without qualifying the repaired product",()=>{
	const p=read("successor-c601940/portable-exchange-base-hosted"),fields=read("successor-c601940/portable-fields-hosted").reports;
	const r=read("package-repair-f3376a0/portable-ticket-install-controls");
	const check=x=>checkNamedPortableTickets(p,fields,x,true);check(r);assert.throws(()=>checkNamedPortableTickets(p,fields,r,false));
	for(const mutate of [
		v=>{v.rows.ordinary.python.pop();}
		, v=>{v.rows.reviewed.python[0].witness.resolution.requested=[];}
		, v=>{v.rows.ordinary.ruby[0].witness.support["tickets.rb"]=p.log;}
		, v=>{v.rows.reviewed.ruby[0].witness.observations.pop();}
		, v=>{v.rows.ordinary.rust[0].witness.resolution.source="path";}
		, v=>{v.rows.reviewed.rust[0].witness.observations[1].outputs[2]="identities:0";}
		, v=>{v.rows.ordinary.rust[0].witness.archive=v.rows.reviewed.rust[0].witness.archive;}
	]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>check(bad));
	}
});
test("both exact releases and all independent installations justify 72 distinct repaired cases",()=>{
	const raw=p=>readFileSync(new URL("../docs/evidence/"+p+".json",import.meta.url));
	const old=p=>raw("successor-c601940/"+p),now=p=>raw("package-repair-f3376a0/"+p);
	const before={base: old("portable-exchange-base-hosted"),fields: old("portable-fields-hosted"),control: now("portable-ticket-install-controls")};
	const managed=now("managed-exchange"),hosted=now("portable-ticket-hosted"),named=JSON.parse(now("portable-ticket-installs"));
	const check=(r,n,existing=new Set())=>repairedPortableTicketPositions(before,managed,r,n,existing);
	const ids=check(hosted,named);assert.equal(new Set(ids).size,72);
	assert.throws(()=>check(hosted,named,new Set([ids[0]])));
	assert.throws(()=>check(before.base,named));assert.throws(()=>check(hosted,JSON.parse(before.control)));
	for(const mutate of [
		v=>{v.rows.ordinary.rust[0].witness.resolution.selected={};}
		, v=>{v.rows.reviewed.python[1].witness.observations.reverse();}
		, v=>{v.rows.reviewed.ruby[0].witness.observations[1].outputs=[""];}
	]){
		const copy=structuredClone(named);mutate(copy);assert.throws(()=>check(hosted,copy));
	}
});

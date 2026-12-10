/** @file Ticket exchanges establish two resource positions on each of two independently verified author routes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addZendTicketCells,zendTicketKeys} from "../../scripts/lib/candidate-zend-ticket-cells.mjs";
const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
const json=id=>JSON.parse(read(id));
test("only direct callback input and result on each PHP-Wasm route are promoted",()=>{
	const r=json("zend-ticket"),ledger=json("ledger"),q={ordinary: json("zend-ticket-install-ordinary"),reviewed: json("zend-ticket-install-reviewed")};
	const keys=["ordinary-source","reviewed-ir"].flatMap(route=>["callback-parameter","callback-result"].map(site=>"php-wasm/resource/"+route+"/"+site));
	const exact=new Map();assert.deepEqual(zendTicketKeys(r,q),keys);
	assert.equal(addZendTicketCells(exact,{},()=>assert.fail("no receipt")),0);assert.equal(addZendTicketCells(exact,ledger,read),4);
	assert.deepEqual([...exact.keys()],keys);
	const conflict=new Map([[keys[3],"prior"]]);assert.throws(()=>addZendTicketCells(conflict,ledger,read));assert.deepEqual([...conflict],[[keys[3],"prior"]]);
	for(const change of [
		(a)=>{a.origin.upload++;}
		, (a)=>{a.builds--;}
		, (a)=>{a.routes.reviewed.review=null;}
		, (a)=>{a.routes.reviewed.model=a.routes.ordinary.model;}
		, (a)=>{a.scope="local";}
		, (a)=>{a.independentExecutions--;}
		, (a)=>{a.summary=a.routes.ordinary.installed;}
		, (_a,b)=>{b.ordinary.runs.shift();}
		, (_a,b)=>{b.reviewed.runs[0].observed[1][1]="71";}
		, (_a,b)=>{b.reviewed.npm.direct["php-wasm"]="0.1.0";}
		, (_a,b)=>{delete b.ordinary.composer.packages["brick/math"];}
	]) {
		const a=structuredClone(r),b=structuredClone(q);change(a,b);assert.throws(()=>zendTicketKeys(a,b));
	}
	const stale=structuredClone(ledger);stale.zendDirectTicket.voComment++;assert.throws(()=>addZendTicketCells(new Map(),stale,read));
	assert.throws(()=>addZendTicketCells(new Map(),ledger,id=>id==="zend-ticket-install-reviewed"?read("zend-ticket-install-ordinary"):read(id)));
});

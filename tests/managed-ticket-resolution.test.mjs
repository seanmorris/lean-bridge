/** @file Historical Ticket controls cannot supply repaired case credit, or mask changes in the public calls and package graph. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkHistoricalTicketInstalls} from "../scripts/lib/managed-ticket-control-inventory.mjs";
import {successorExchangeObservation} from "../scripts/lib/successor-exchange-observations.mjs";
const read=file=>readFileSync(new URL("../docs/evidence/"+file,import.meta.url));
test("an authenticated earlier exchange is not a repaired release",()=>{
	const old=JSON.parse(read("successor-c601940/managed-exchange-hosted.json"));
	assert.equal(successorExchangeObservation("managed",old).positions.length,96);
	assert.throws(()=>successorExchangeObservation("managed",old,true));
	assert.throws(()=>successorExchangeObservation("portable",old,true));
});
test("all six restored managed packages retain the exact public field behavior and dependency graphs",()=>{
	const prior=read("successor-c601940/managed-exchange-hosted.json"),record=JSON.parse(read("package-repair-f3376a0/managed-ticket-install-controls.json"));
	const check=r=>checkHistoricalTicketInstalls(prior,r);check(record);
	for(const mutate of [
		r=>{r.scope="repaired-managed-ticket-installs";}
		, r=>{delete r.rows.reviewed.jvm;}
		, r=>{r.rows.ordinary.jvm.rows.ordinary.resolution.direct.push("org.other:runtime:1");}
		, r=>{const row=r.rows.reviewed.jvm.rows.reviewed;row.resolution.files[Object.keys(row.resolution.files)[0]]="0".repeat(64);}
		, r=>{r.rows.reviewed.dotnet.rows.reviewed.resolution.compile=[];}
		, r=>{r.rows.ordinary.dotnet.rows.ordinary.archive=r.rows.reviewed.dotnet.rows.reviewed.archive;}
		, r=>{r.rows.reviewed.php.rows.reviewed.resolution.direct["brick/math"]="1.0.0";}
		, r=>{r.rows.ordinary.jvm.rows.ordinary.facts.kotlin.runs=["0\n","0\n"];}
	]){
		const bad=structuredClone(record);mutate(bad);assert.throws(()=>check(bad));
	}
});

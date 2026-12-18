/** @file Named callback crossings alone cannot establish the enclosing function's direct return. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {installedExportReturns,repairedPortableResultCases} from "../scripts/lib/repaired-portable-result.mjs";
import {weightedFieldSite} from "../scripts/lib/repaired-weighted-field.mjs";

const read=name=>readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-"+name+".json",import.meta.url));
const raw=read("callback-subtype"),parent=JSON.parse(raw),w=JSON.parse(read("subtype-export-result"));
test("all six outer Subtype returns use the actual positive result from the named installs",()=>{
	const ids=repairedPortableResultCases(raw,w);assert.deepEqual(ids,w.positions);assert.equal(ids.length,6);
	assert.ok(ids.every(id=>id.endsWith("/result")&&!parent.positions.includes(id)));
	for(const change of [r=>{r.routes.ordinary.site.position="callback-result";},r=>{delete r.routes.reviewed.clients.rust;},r=>{r.routes.ordinary.clients.python.reverse();},r=>{r.routes.reviewed.upload=r.routes.ordinary.upload;}])
	{const bad=structuredClone(w);change(bad);assert.throws(()=>repairedPortableResultCases(raw,bad));}
});
test("a changed probe, a missing relocated call, or a different package does not establish a result",()=>{
	for(const change of [r=>{r.runs.ruby.bounds=r.runs.ruby.source;},r=>{r.runs.ruby.observations.pop();},r=>{r.local.ruby.observations[0].outputs[1]="callback only";},r=>{r.packages.ruby.archive=r.runs.rust.archive;}])
	{const bad=structuredClone(parent.routes.ordinary);change(bad);assert.throws(()=>installedExportReturns("ruby",bad));}
});
test("Weighted proves the field, not a direct Subtype parameter or all fields of the checked record",()=>{
	const raw=read("callback-checked-record"),w=JSON.parse(read("weighted-subtype-field")),row=JSON.parse(raw).routes.ordinary;
	const ids=repairedPortableResultCases(raw,w,true);assert.deepEqual(ids,w.positions);assert.equal(ids.length,6);assert.ok(ids.every(id=>id.endsWith("/field")));
	const bad=structuredClone(w);bad.routes.ordinary.site.field="limit";assert.throws(()=>repairedPortableResultCases(raw,bad,true));
	assert.throws(()=>repairedPortableResultCases(raw,w,false));row.runs.ruby.source=row.runs.ruby.bounds;
	assert.throws(()=>installedExportReturns("ruby",row,true));
	assert.throws(()=>weightedFieldSite({types: [{id: "lean:CallbackCheckedRecords.Weighted",kind: "record",representation: "copied",fields: []}]}));
});

/** @file Prevent local replays, the second Python floor and erased proof payloads from being silently dropped. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {portableRepairPositions} from "../scripts/lib/successor-portable-checked-positions.mjs";
import {repairedPortableReceipts,verifiedPortableRepairCases} from "../scripts/lib/repaired-portable-receipts.mjs";

for(const suite of Object.keys(repairedPortableReceipts))test(suite+" counts both routes only with fresh local installs",()=>{
	const path="docs/evidence/package-repair-f3376a0/portable-"+suite+".json";let raw;
	try
	{raw=readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
	{if(error.code!=="ENOENT")throw error;raw=execFileSync("git",["show","HEAD:"+path]);}
	const ids=verifiedPortableRepairCases(suite,raw);assert.equal(ids.length,suite==="callback-subtype"?12:24);
	assert.throws(()=>verifiedPortableRepairCases(suite,Buffer.concat([raw,Buffer.from(" ")])));
	const mutations=[
		r=>{delete r.routes.reviewed.local.ruby;}
		, r=>{r.routes.ordinary.local.python.pop();}
		, r=>{r.routes.reviewed.runs.ruby.resolution.requested=["./component.gem"];}
		, r=>{r.routes.ordinary.local.rust.observations[1].outputs[0]="not executed";}
		, r=>{r.routes.reviewed.local.rust.lock=r.routes.ordinary.comparison;}
		, r=>{r.uploads.ordinary.id=r.uploads.reviewed.id;}
	];
	if(suite==="callback-checked-record")mutations.push(r=>{r.routes.reviewed.proof.payload.push("ordered");});
	for(const change of mutations)
	{const r=JSON.parse(raw);change(r);assert.throws(()=>portableRepairPositions(suite,r));}
});

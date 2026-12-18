/** @file Ensure candidate credit requires the exact C/C++ Fin releases and all four original trials. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addDirectFinCells} from "../../scripts/lib/candidate-direct-fin-cells.mjs";
import {directFinRoutes} from "../../scripts/lib/candidate-direct-fin.mjs";
import "../candidate-direct-fin-inputs.test.mjs";

const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
test("direct fixed Fin qualifies exactly eight C-family positions",()=>{
	const ledger=JSON.parse(read("ledger")),exact=new Map();
	assert.equal(addDirectFinCells(exact,ledger,read),8);
	const want=directFinRoutes.flatMap(r=>["c","cpp"].flatMap(h=>["parameter","result"].map(p=>[h,"fin",r,p].join("/"))));
	assert.deepEqual([...exact.keys()].sort(),want.sort());assert.throws(()=>addDirectFinCells(exact,ledger,read));assert.equal(exact.size,8);
});
test("rehashed compact receipts cannot substitute a build, skip relocation or invent a Fin result",()=>{
	const ledger=JSON.parse(read("ledger")),original=JSON.parse(read("direct-fin"));
	const change=[
		row=>{row.originals[1]=row.originals[0];}
		, row=>{row.originals[0].route="reviewed-ir";}
		, row=>{row.originals.pop();}
		, row=>{row.originals[1].clients.cpp.relocation.runs.pop();}
		, row=>{row.originals[1].clients.c.dispatch.observed[2][2][0]++;}
		, row=>{row.originals[0].clients.cpp.relocation.runs[1].stdout="fin-ok:9999\n";}
		, row=>{row.release.archives.c=row.release.archives.cpp;}
		, row=>{row.release.sourceTree=original.routes["reviewed-ir"].release.sourceTree;}
	];
	for(const edit of change)
	{
		const r=structuredClone(original);edit(r.routes["ordinary-source"]);
		const bytes=Buffer.from(canonicalJson(r)),pin={...ledger,directFin: {...ledger.directFin,receipt: sha256(bytes)}},exact=new Map();
		assert.throws(()=>addDirectFinCells(exact,pin,()=>bytes));assert.equal(exact.size,0);
	}
});

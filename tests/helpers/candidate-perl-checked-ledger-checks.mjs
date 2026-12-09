import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPerlCheckedCells,checkedPerlReceiptKeys} from "../../scripts/lib/candidate-perl-checked-cells.mjs";

const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
const base=JSON.parse(read("perl-callback-subtype")),ledger=JSON.parse(read("ledger"));
const origin={verifier:"5c3986a1040b6bd33196d66181d4b41beb7b91d4",run:48261845236,job:148157415192};
test("32 CPAN installs give six distinct Subtype positions, not direct arguments or fields",()=>{
	const cells=new Map();
	assert.equal(addPerlCheckedCells(cells,ledger,read),6);
	const want=["ordinary-source","reviewed-ir"].flatMap(r=>["result","callback-parameter","callback-result"].map(p=>"perl/subtype/"+r+"/"+p));
	assert.deepEqual([...cells.keys()].sort(),want.sort());
	const existing=new Map([[want.at(-1),{}]]);
	assert.throws(()=>addPerlCheckedCells(existing,ledger,read));assert.equal(existing.size,1);
});
test("even matching independent manifests cannot omit an install mode or change its ABI or checks",()=>{
	for(const edit of [g=>g.observed.pop(),g=>{g.observed[0].mode="build-xs";},
		g=>{g.observed[0].abi.useithreads="";},g=>{g.observed[0].outcome.rejected=0;},
		g=>{g.packages.component.requires=[];}]){
		const r=structuredClone(base);
		for(const t of r.trials)edit(t.packs.reviewed);
		const {schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}=r;
		r.comparison=sha256(canonicalJson({schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}));
		assert.throws(()=>checkedPerlReceiptKeys("subtype",r,origin));
	}
});
test("a different workflow log, upload, or callback direction cannot qualify against the retained pin",()=>{
	for(const edit of [r=>{r.log="f".repeat(64);},r=>{r.hosted.uploads.control.upload++;},
		r=>{r.coverage.sites.parameter=r.coverage.sites["callback-parameter"];},
		r=>{r.coverage.sites.result.carrier.name="int";}]){
		const r=structuredClone(base);edit(r);const raw=canonicalJson(r),cells=new Map();
		assert.throws(()=>addPerlCheckedCells(cells,{...ledger,perlCallbackSubtype:{...ledger.perlCallbackSubtype,sha256:sha256(raw)}},()=>raw));
		assert.equal(cells.size,0);
		if(JSON.stringify(r.coverage)!==JSON.stringify(base.coverage))assert.throws(()=>checkedPerlReceiptKeys("subtype",r,origin));
	}
});

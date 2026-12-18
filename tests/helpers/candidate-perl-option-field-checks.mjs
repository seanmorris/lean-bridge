/** @file Check the outer optional field of the installed Perl record. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addPerlOptionField,optionFieldSite,perlOptionField} from "../../scripts/lib/candidate-perl-option-field.mjs";
import {structuredCallableReviewedIr} from "./structured-callable-fixture.mjs";

test("only the outer Option in the actual Perl record qualifies",()=>{
	const read=n=>readFileSync(new URL("../fixtures/structured-callable-consumers/"+n,import.meta.url));
	const check=ir=>perlOptionField(ir,read("perl.pl"),read("perl-values.pl"));
	const ir=structuredCallableReviewedIr();
	assert.deepEqual(check(ir),optionFieldSite);
	for(const change of [
		r=>{const f=r.types.find(t=>t.id===optionFieldSite.record).fields.find(f=>f.name==="nested"); f.type=f.type.arguments[0];}
		, r=>{r.types.find(t=>t.id===optionFieldSite.record).fields.find(f=>f.name==="nested").name="elsewhere";}
		, r=>{r.declarations.find(d=>d.id===optionFieldSite.export).result.type={kind: "primitive",name: "nat"};}
	]){
		const bad=structuredClone(ir);change(bad);assert.throws(()=>check(bad));
	}
	assert.throws(()=>perlOptionField(ir,read("perl-values.pl"),read("perl.pl")));
});

test("both independent builds are required; ABI, mode and nested payload are not extra cases",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")), map=new Map();
	assert.equal(addPerlOptionField(map,ledger,read),2);
	assert.deepEqual([...map.keys()],["perl/option/ordinary-source/field","perl/option/reviewed-ir/field"]);
	const one=new Map([["perl/option/reviewed-ir/field",{}]]);
	assert.throws(()=>addPerlOptionField(one,ledger,read));assert.equal(one.size,1);
	for(const change of [r=>r.builds.pop(),r=>{r.builds[0].routes[1]=r.builds[0].routes[0];}])
{
		const fresh=new Map(), r=JSON.parse(read("perl-option-field"));change(r);
		assert.throws(()=>addPerlOptionField(fresh,ledger,n=>n==="perl-option-field"?Buffer.from(JSON.stringify(r)):read(n)));
		assert.equal(fresh.size,0);
}
});

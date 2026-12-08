/** @file Direct Perl positions require both authenticated builds, real output comparisons and full ABI coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlCollectionExports,addPerlCollectionExports} from "../../scripts/lib/candidate-perl-collection-exports.mjs";
import {collectionReviewedIr} from "./collection-fixture.mjs";

const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
test("Perl array and record exports are observed in both directions, not merely at a field",()=>{
	const ir=collectionReviewedIr(),source=readFileSync(new URL("../fixtures/collection-consumers/perl.pl",import.meta.url),"utf8");
	assert.deepEqual(Object.keys(perlCollectionExports(ir,source)),["array","record"]);
	for(const edit of [x=>{x.declarations.find(d=>d.name.endsWith("arrayReverseUInt32")).result.type={kind: "primitive",name: "uint32"};},x=>{x.declarations.find(d=>d.name.endsWith("recordSingle")).parameters=[];}])
	{const bad=structuredClone(ir);edit(bad);assert.throws(()=>perlCollectionExports(bad,source));}
	for(const term of ["public API recovers after errors","18446744073709551615)), LeanBridge::Collections::Single->new(value => 0)","qr/sparse/","leaf($type, $actual->[$i][$_]"]) assert.throws(()=>perlCollectionExports(ir,source.replaceAll(term,"unobserved")));
});
test("eight distinct Perl collection exports require the original observations and two matching signature projections",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map();assert.equal(addPerlCollectionExports(m,ledger,read),8);assert.throws(()=>addPerlCollectionExports(m,ledger,read));
	assert.ok([...m.keys()].every(k=>/^perl\/(?:array|record)\/(?:ordinary-source|reviewed-ir)\/(?:parameter|result)$/u.test(k)));
	for(const edit of [r=>{r.builds.pop();},r=>{r.builds[0].routes[0].binding=r.builds[0].routes[1].binding;},r=>{r.builds[1].routes[1].signatures.record="lean:Collections.recordInspect";},r=>{r.caller=r.parent;}])
	{
		const r=JSON.parse(read("perl-collection-exports"));edit(r);const raw=canonicalJson(r),empty=new Map();
		assert.throws(()=>addPerlCollectionExports(empty,{...ledger,perlCollectionExports: {...ledger.perlCollectionExports,sha256: sha256(raw)}},k=>k==="perl-collection-exports"?raw:read(k)));assert.equal(empty.size,0);
	}
	const without={...ledger};delete without.perlRecordFields;assert.throws(()=>addPerlCollectionExports(new Map(),without,read));
});

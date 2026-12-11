/** @file Keep direct checked-subtype input/output and nested nominal subtype fields separate in the stock SDK ledger. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nominalPrimitiveSubtypeFields,nominalPrimitiveSubtypeReview} from "../../tests/helpers/nominal-primitive-subtype-fixture.mjs";
import {nominalPrimitiveSubtypeNativeConfiguration,nominalPrimitiveSubtypeNativeCounts} from "../../tests/helpers/nominal-primitive-subtype-native-fixture.mjs";
import {structuralSubtypeConfiguration,structuralSubtypeReview} from "../../tests/helpers/structural-subtype-installed-fixture.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration} from "./candidate-direct-subtype.mjs";
import {inspectStockValueSdk,nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

const families={
	scalar: {
		fixture: "structural-subtypes"
		, module: "StructuralSubtypes"
		, source: "a5c559c1122a1bdc2a2264b2d1a0f5987b71fcbb1fddd400948f34a0cb211a5f"
		, review: structuralSubtypeReview
		, configuration: r=>structuralSubtypeConfiguration(r,nestedHosts)
		, trees: {ordinary: "9b07b41e48a61ba40f50884e323ba2442853c899e820bb73e46c78858d4fde5b",reviewed: "e6882f3f570e5be3cfc9e7346dd509f18f9650c962644d25d694df8e20a3515b"}
		, callers: {ordinary: ["fb0032fa08e6a03b4533b552c9716301e0a9527942ea49241e9c7fb06cce797e","ad25d8b8576768f8d27f3605159c10c3c9d1b18bca45f823c837afd61af77b98"],reviewed: ["5a55407be72c6ea79427acd756fb1f3635ed1538266fc6b7020afc145600e83c","4f955305c2b0b5d272a0d68f21056a1085dde6d38fe50b17f9a453f62af33ff4"]}
		, sites: ["subtype/parameter","subtype/result"]
	}
	, field: {
		fixture: "nominal-primitive-subtypes"
		, module: "NominalPrimitiveSubtypes"
		, source: "1b82df85335f49de3dbfbef1d0070f42ecf83cd1896936a28b71de47af1994a9"
		, review: ()=>nominalPrimitiveSubtypeReview(false)
		, configuration: r=>nominalPrimitiveSubtypeNativeConfiguration(r,"full")
		, trees: {ordinary: "bf4c7010b2c82d3779f6731dfe2c3e729c894c089cb17c1e543349f8dd025fe6",reviewed: "ddb123329395d858e2d3f32a3d2aeba7021d027aa2ec511c79cbd43b5c1102b9"}
		, callers: {ordinary: ["85e09e9c7d523d5bbd666e5aa16d2e12ed0cb7aa6ceba7cb4e9995d5cf192458","990b1590d8227a824388b190388ef2ae29213b4f36bef1c5ff5ce5a7c794c663"],reviewed: ["0434c53c85786dd1678e7be7f5b4849814e7e83f77831ef79c3280e2336a8480","4b861ac425a42f4d0dac0d3b146d7521498db4263e2f053ac7723c1500904ceb"]}
		, sites: ["subtype/field"]
	}
};
const counts=(family,h)=>family==="field"?nominalPrimitiveSubtypeNativeCounts[h].full:{checks: h==="c"?4049:4047};
const output=(family,h)=>family==="field"?canonicalJson(counts(family,h)):"structural-subtype-ok:"+counts(family,h).checks+"\n";
/**
 * Select a closed fixture family.
 *
 * @param family - Scalar only or fields only.
 */
export function subtypeSiteFamily(family)
{
	assert.ok(Object.hasOwn(families,family));return families[family];
}
/**
 * Require nineteen per-field input constructors and no result constructors. Neither packet itself is a scalar subtype.
 *
 * @param ir - Binding parsed from the actual installed package.
 */
export function checkNominalSubtypeFields(ir)
{
	for(const choice of ["A","B"])
	{
		const id="lean:NominalPrimitiveSubtypes.echo"+choice,ds=ir.declarations.filter(d=>d.id===id);assert.equal(ds.length,1);
		const [d]=ds,packet={kind: "named",id: "lean:NominalPrimitiveSubtypes.Packet"};
		assert.deepEqual(d.parameters.map(v=>v.type),[packet]);assert.deepEqual(d.result.type,packet);
		const {parameters,result}=d.source.extensions["lean-lang.org/refinements"];assert.equal(parameters.length,1);
		for(const [tree,input] of [[parameters[0],true],[result,false]])
		{
			assert.equal(tree.kind,"record");assert.deepEqual(tree.fields.map(f=>f.name),[...nominalPrimitiveSubtypeFields.map(f=>f.name),"digit"]);
			for(const [i,f] of nominalPrimitiveSubtypeFields.entries())assert.deepEqual(tree.fields[i].refinement,{kind: "subtype",constructor: input?"NominalPrimitiveSubtypes."+f.constructor+choice:null});
			assert.deepEqual(tree.fields.at(-1).refinement,{kind: "fin",bound: "3"});
		}
	}
}
/**
 * Preserve the original host tests (only the diagnostic slot name changes with the author route).
 *
 * @param family - Closed fixture family.
 * @param route - Independent author route.
 * @param host - C or C++.
 * @param read - Immutable Git blob reader.
 */
export function siteCaller(family,route,host,read)
{
	const f=subtypeSiteFamily(family);assert.ok(nestedRoutes.includes(route)&&nestedHosts.includes(host));
	const dir=family==="field"?"nominal-primitive-subtype":"structural-subtype",b=read("tests/fixtures/"+dir+"-consumers/"+host+"."+host);
	const src=family==="scalar"?adaptSubtypeCaller(b,route==="ordinary"?"ordinary-source":"reviewed-ir"):Buffer.from((route==="reviewed"?'#define PRIMITIVE_PARAMETER_PREFIX "value"\n':"")+b.toString());
	assert.equal(sha256(src),f.callers[route][nestedHosts.indexOf(host)]);return src;
}
/**
 * Check this family against a genuine prepared release with both pkg-config and CMake clients.
 *
 * @param family - Scalar or field.
 * @param dir - Route build directory.
 * @param route - Author route.
 * @param read - Immutable product input reader.
 * @param visit - Exercise or independently replay the caller.
 * @param blobs - Root containing this release's archive bytes.
 */
export function inspectSubtypeSite(family,dir,route,read,visit,blobs=dir)
{
	const f=subtypeSiteFamily(family);
	return inspectStockValueSdk(dir,route,visit,blobs,{
		name: f.module.toLowerCase()
		, module: f.module
		, source: f.source
		, tree: f.trees[route]
		, expected: f.review()
		, configuration: f.configuration(route)
		, lean: read("tests/fixtures/onboarding/"+f.fixture+"/"+f.module+".lean")
		, witness: (ir,h,header)=>subtypeSiteWitness(family,route,ir,h,header,read)
	});
}
/**
 * Join literal positive and negative public calls to the header and the installed directional IR.
 *
 * @param family - Direct or nested field witness.
 * @param route - Ordinary or reviewed diagnostics.
 * @param ir - Actual compiled IR.
 * @param h - C or C++ profile.
 * @param header - Public header from the closed tarball.
 * @param read - Read the unmodified public application.
 */
export function subtypeSiteWitness(family,route,ir,h,header,read)
{
	const c=h==="c",caller=siteCaller(family,route,h,read),src=caller.toString(),values=counts(family,h);
	if(family==="scalar")
	{
		checkSubtypeDeclaration(ir);assert.ok(header.includes(c?"structuralsubtypes_gmp_scalar(":"scalar("));
		for(const s of c?["structuralsubtypes_scalar(huge, count, &error)","mpz_cmp(count, huge) == 0","structuralsubtypes_scalar(count, count, &error)"]:["api::scalar(huge) == huge","api::scalar(0)"])assert.ok(src.includes(s));
		assert.ok(src.includes(" was rejected by StructuralSubtypes.checkedPositive"));
	}
	else
	{
		checkNominalSubtypeFields(ir);for(const s of ["nat_value","uint32_value","text_value"])assert.ok(header.includes(s));
		for(const s of ["natA","uint32A",".natValue was rejected by NominalPrimitiveSubtypes.nat"])assert.ok(src.includes(s));
	}
	return {caller,sites: subtypeSiteFamily(family).sites,values,stdout: output(family,h),checks: values.checks};
}
/**
 * Return exactly eight direct cells or four field cells across both hosts and both authors.
 *
 * @param family - Fixture whose actual public calls determine the credit.
 * @param rows - Observed packages.
 */
export function subtypeSitePositions(family,rows)
{
	const f=subtypeSiteFamily(family),ids=[];assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);
	for(const route of nestedRoutes)
	{
		const path=route==="ordinary"?"ordinary-source":"reviewed-ir",these=rows.filter(r=>r.path===path);assert.deepEqual(these.map(r=>r.profile).sort(),nestedHosts);
		for(const k of ["binding","model","receipt","tree"])assert.equal(new Set(these.map(r=>r[k])).size,1,k);
		for(const r of these)
		{
			const h=r.profile;assert.deepEqual([r.caller,r.tree,r.sites,r.checks,r.stdout],[f.callers[route][nestedHosts.indexOf(h)],f.trees[route],f.sites,counts(family,h).checks,sha256(output(family,h))]);
			assert.equal(r.archive.path,"archives/"+f.module.toLowerCase()+"-1.0.0-"+h+".tar.gz");
			for(const id of [r.binding,r.model,r.receipt,r.header,r.manifest,r.runtime,r.archive.sha256])assert.match(id,/^[0-9a-f]{64}$/u);
			for(const s of f.sites)ids.push([h,"subtype",path,s.split("/")[1]].join("/"));
		}
	}
	assert.equal(new Set(ids).size,family==="scalar"?8:4);return ids.sort();
}

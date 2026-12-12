/** @file Exercise a varied recursive tree inside a record, not just at a function boundary. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {recursiveReviewedIr} from "../../tests/helpers/recursive-fixture.mjs";
import {recursiveFieldSites} from "./candidate-portable-recursive-field.mjs";
import {nativeInstalledPositions} from "./successor-native-installed-positions.mjs";
import {inspectStockValueSdk,nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

const name="recursive",fixture="tests/fixtures/onboarding/npm-recursive";
const pins={ordinary: "5b044ae888cbe1a236ac2b545a111f813af710906299789a3749c6506dbebb0c",reviewed: "e0598b7472f3732ce630c1680ba680fcb3b7f0406ad56cccfe667373bf95346b"};
const callerIds={c: "6a266ac3b3dffbe797915d4aec0f6c143f720f5a473a4fc6c727c18fd69b920b",cpp: "84c86b2bd43e23b9f9c39fe3ee3982c22b44a07c453f93a728b8beeb3b9400a3"};
const review=()=>{const ir=recursiveReviewedIr();assert.equal(sha256(canonicalJson(ir)),"7e9a6b7e08de56aa8921798e0170af918c341d36d2bf74f293025de6485596c5");return ir;};
const config=route=>{assert.ok(nestedRoutes.includes(route));return {schemaVersion: 1,modules: ["Recursive"],targets: Object.fromEntries(nestedHosts.map(h=>[h,{name,version: "1.0.0"}])),...route==="ordinary"?{exports: review().declarations.map(d=>d.source.declaration)}:{}};};
const checks=()=>["leaf","empty-branch","negative-nested-Nat","unchanged-output","recovered","owned-children"];
const output=()=>"recovered branch: 2 children, retained leaf: 73\n";
const caller=(route,h)=>{
	assert.ok(nestedRoutes.includes(route)&&nestedHosts.includes(h));const b=readFileSync(new URL("../../tests/fixtures/successor-recursive-field/consumer."+h,import.meta.url));assert.equal(sha256(b),callerIds[h]);return b;
};
const inspect=(dir,route,read,visit,blobs=dir)=>inspectStockValueSdk(dir,route,visit,blobs,{
	name
	, module: "Recursive"
	, configuration: config(route)
	, expected: review()
	, tree: pins[route]
	, source: "e63ad95cf9c5cea264803a470498b0e2c6a1b419382d671894785e3b998009f3"
	, lean: read(fixture+"/Recursive.lean")
	, header: h=>"include/"+(h==="c"?"recursive.h":"recursive.hpp")
	, witness: (ir,h,header)=>{
		assert.deepEqual(recursiveFieldSites(ir),recursiveFieldSites(review()));assert.ok(header.includes(h==="c"?"recursive_envelope(":" envelope("));
		return {caller: caller(route,h),sites: ["recursive/field"],checks: checks(),stdout: output()};
	}
});
const positions=rows=>nativeInstalledPositions(rows,{name,pins,callerIds,shape: "recursive",position: "field",checks,output});
export const nativeRecursiveFieldSpec={fixture,pins,config,review,reviewFile: "reviewed.binding-ir.json",caller,inspect,positions};

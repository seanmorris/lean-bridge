/** @file Original callback coverage is not by itself an enclosing result or a check on a refined weight field. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {npmRefinementPositions} from "../scripts/lib/repaired-npm-refinement-sites.mjs";
import {weightSite} from "../scripts/lib/repaired-weighted-field.mjs";

const old=suite=>JSON.parse(readFileSync(new URL("../docs/evidence/successor-c601940/npm-"+suite+"-hosted.json",import.meta.url)));
test("a scalar output needs a direct return site in each shipped package, not merely the callback return",()=>{
	const r=old("callback-subtype"),site={declaration: "lean:CallbackSubtypes.callHost",position: "result",carrier: {kind: "primitive",name: "nat"},refinement: {kind: "subtype",constructor: null}};
	assert.throws(()=>npmRefinementPositions(r,false));
	r.refinements=Object.fromEntries(r.named.routes.map(({route,facts})=>[route,{site,ir: facts.ir,component: facts.component}]));
	assert.equal(npmRefinementPositions(r,false).length,10);assert.throws(()=>npmRefinementPositions(r,true));
	r.refinements.ordinary.site={...site,position: "callback-result"};assert.throws(()=>npmRefinementPositions(r,false));
});
test("the original strict TS program checks Interval, not Weighted",()=>{
	const r=old("callback-checked-record");
	const weight=readFileSync(new URL("fixtures/candidate-npm-consumers/callback-weight.ts",import.meta.url));
	assert.equal(sha256(weight),"cc590d6846b56aa3b59a370c33755c90e3c04b9a8bd565b0886a14734ecd8c9a");
	r.refinements=Object.fromEntries(r.named.routes.map(({route,facts,clients})=>[route,{site: weightSite,ir: facts.ir,component: facts.component,typed: clients.profiles["node-typescript"]}]));
	assert.throws(()=>npmRefinementPositions(r,false));
});

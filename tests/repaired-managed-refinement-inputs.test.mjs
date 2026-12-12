/** @file Audit the exact difference between earlier and repaired callback author and installer inputs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {repairedManagedRefinementInputs} from "../scripts/lib/repaired-managed-refinement-inputs.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
for(const [kind,pin] of [["subtype","c8a8903f11e344c02e30bdc005a57fb7ab6d2092827af2ae716e058d9e873e7f"],["fin","a041100461605dec0194a4b02bd1487a12cf7cc206bbdec1a15d9ba526c817e8"]])
	test(kind+" keeps the original four callers, Lean contracts and both author routes",()=>{
		const raw=read("docs/evidence/candidate-226b7fe8/managed-callback-"+kind+".json");assert.equal(sha256(raw),pin);const r=JSON.parse(raw);
		assert.throws(()=>repairedManagedRefinementInputs(kind,r));
		// Exactly one imported fixture helper was updated; it now imports a second helper.
		r.inputs["tests/helpers/copied-fixture-install.mjs"]="d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707";
		r.inputs["tests/helpers/pkg-config-arguments.mjs"]="ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0";
		assert.match(repairedManagedRefinementInputs(kind,r),/^[a-f0-9]{64}$/u);
		r.callers.kotlin=r.callers.java;assert.throws(()=>repairedManagedRefinementInputs(kind,r));
	});

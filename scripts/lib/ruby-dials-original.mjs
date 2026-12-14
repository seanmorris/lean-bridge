/** @file Immutable original Ruby Dials authority, separate from repaired compiler and stock execution evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rubyImmediateKeys} from "./candidate-ruby-immediate-cells.mjs";
import {rubyDialsProducer,rubyDialsOrder} from "./candidate-dials-replay.mjs";
import {dialsRoutes} from "./candidate-dials.mjs";
export const rubyDialsOriginalHash="03cbe5366b7de26d67cfe95b40eec76b8c4efb3e44d3bff7506bb0a10db11399";
export const rubyDialsOriginalSpec={
	verifier: rubyDialsProducer.verifier
	, groups: dialsRoutes
	, workflow: "candidate-ruby-immediate.yml"
	, tag: "ci/vo1224-ruby-immediate/"
	, title: "Install the exact Ruby Dials gems and exercise synchronous iterators"
	, steps: ["Check out the verifier","Check out the immutable candidate","Verify both revisions and prepare Ruby and Lean","Produce both Ruby author selections twice and run the installed applications",...dialsRoutes.map(r=>"Retain "+r+" Dials archives and observations")]
	, checkOrder: rubyDialsOrder
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["ruby-immediate-"+r+"-",192]]))
};
/** Load the complete original acceptance, not a source-only or reconstructed substitute. */
export function rubyDialsOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/ruby-immediate.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),rubyDialsOriginalHash);assert.equal(raw.toString(),canonicalJson(r));assert.equal(rubyImmediateKeys(r).length,2);return r;
}

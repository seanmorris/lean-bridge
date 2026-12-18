/** @file Immutable Rust Dials crate authority, distinct from repaired compiler and stock Cargo evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rustImmediateKeys} from "./candidate-rust-immediate-cells.mjs";
import {rustDialsProducer} from "./candidate-rust-dials-archive.mjs";
import {dialsRoutes} from "./candidate-dials.mjs";
export const rustDialsOriginalHash="23449338db12dd36055efd220a001ae454adf118e2175412f00c24a065f491a3";
export const rustDialsOriginalSpec={
	verifier: rustDialsProducer.verifier
	, groups: dialsRoutes
	, workflow: "candidate-rust-immediate.yml"
	, tag: "ci/vo1224-rust-immediate/"
	, title: "Rebuild Dials crates twice and exercise relocated Cargo clients"
	, steps: ["Check out the verifier","Check out the immutable Rust producer","Verify inputs and install the pinned Lean and Rust compilers","Fetch the locked third-party Cargo graph","Exercise both author routes twice and run their registry-resolved clients",...dialsRoutes.map(r=>"Retain "+r+" Dials crate pairs and observations")]
	, start: "clean Rust Dials build and registry-resolved clients"
	, finish: "Verified Rust Dials groups: "
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["rust-immediate-"+r+"-",192]]))
};
/** Load the actual original installed acceptance, not a reconstructed compiler claim. */
export function rustDialsOriginal()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/rust-immediate.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),rustDialsOriginalHash);assert.equal(raw.toString(),canonicalJson(r));assert.equal(rustImmediateKeys(r).length,2);return r;
}

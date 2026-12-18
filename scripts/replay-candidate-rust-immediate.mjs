/** @file Replay both Rust Dials builds and compare their installed iterator clients. */
import assert from "node:assert/strict";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {replayDials} from "./lib/candidate-dials-trial-replay.mjs";
import {rustDialsProducer,readDialsCrates,checkRustDialsInstall} from "./lib/candidate-rust-dials-archive.mjs";
import {installRustDials} from "./lib/candidate-rust-immediate-install.mjs";
const treePin="be6b801961072ed9be7a62e884f04c2f684173de6fd529ca4f68397e8011ad9e";
const {verifier}=rustDialsProducer,limit=192;
const spec={
	verifier
	, groups: dialsRoutes
	, workflow: "candidate-rust-immediate.yml"
	, tag: "ci/vo1224-rust-immediate/"
	, title: "Rebuild Dials crates twice and exercise relocated Cargo clients"
	, steps: [
		"Check out the verifier"
		, "Check out the immutable Rust producer"
		, "Verify inputs and install the pinned Lean and Rust compilers"
		, "Fetch the locked third-party Cargo graph"
		, "Exercise both author routes twice and run their registry-resolved clients"
		, ...dialsRoutes.map(r=>"Retain "+r+" Dials crate pairs and observations")]
	, start: "clean Rust Dials build and registry-resolved clients"
	, finish: "Verified Rust Dials groups: "
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["rust-immediate-"+r+"-",limit]]))};
await replayDials({
	target: "cargo"
	, treePin
	, sourcesPin: "cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176"
	, producer: rustDialsProducer
	, scope: "installed-rust-synchronous-iterator"
	, title: "Rust Dials"
	, spec
	, readArchive: readDialsCrates
	, packageFields: v=>({packages: v.pair})
	, check: checkRustDialsInstall
	, install: installRustDials
	, compareInstalled: assert.deepEqual
	, /**
	 * Check independent Rust artifacts against their shared runtime or provider.
	 *
	 * @param a - First Dials build.
	 * @param b - Second Dials build.
	 */
	compareBuilds(a,b){assert.notEqual(a.packages.component.artifacts[0].sha256,b.packages.component.artifacts[0].sha256);assert.deepEqual(a.packages.provider,b.packages.provider);}
});

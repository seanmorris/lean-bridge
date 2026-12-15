/** @file Test Cargo's installed immediate cursors, through the frozen crate and its own resolved runtime. */
import {runDialsProducer} from "./lib/candidate-dials-producer.mjs";
import {dialsCratePair,installRustDials} from "./lib/candidate-rust-immediate-install.mjs";
await runDialsProducer({
	target: "cargo"
	, treePin: "be6b801961072ed9be7a62e884f04c2f684173de6fd529ca4f68397e8011ad9e"
	, sourcesPin: "cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176"
	, start: (r,p)=>r+"/"+p+": clean Rust Dials build and registry-resolved clients"
	, installed: (r,p)=>r+"/"+p+" verified "
	, finish: "Verified Rust Dials groups: "
	, inspect: packages=>({packages: dialsCratePair(packages)})
	, install: installRustDials
});

/** Pinned producer identities and setup for the PHP-Wasm signature suites. */
import assert from "node:assert/strict";
import {checkSignatureSteps,fetchSignatureOrigin} from "./candidate-serial-signature-origin.mjs";

export const zendSignatureProducer={run:48297100282,job:148279315688,tag:"ci/vo1224-zend-signatures/",verifier:"cd6351819d1f011740fff2c4401a685fa2821ea0"};
const defaultsRetry={run:48301357971,job:148294196127,verifier:"35c665669265abff3f39d147b083405b53131bb4",tag:"ci/vo1224-zend-signatures-defaults/",attempted:["defaults"]};
export const zendProducerFor=id=>{assert.ok(["defaults","dependent","specializations"].includes(id));return id==="defaults"?defaultsRetry:zendSignatureProducer;};
const runStep=id=>"Run both clean "+id+" builds in Node and Chromium",uploadStep=(id,route)=>"Retain "+id+" "+route+" releases and both original installations";
const spec={runStep,uploadStep,setup:["Check out verifier","Check out the immutable candidate","Check frozen signature inputs and install build prerequisites","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available","Verify that the shared PHP-Wasm runtime is ready"],
	workflow:"candidate-zend-signatures.yml",jobName:"Install wasm32 PHP signature releases in Node and Chromium",label:"Zend",uploadPrefix:"zend-signature-",maxMiB:128,
	conditionalSetup(outcome){
		const cold=outcome("Check out the exact Lean runtime sources for a cold build");
		assert.ok(["success","skipped"].includes(cold));assert.equal(outcome("Build the pinned shared wasm32 runtime when not restored"),cold);
	}};
export const checkZendSignatureSteps=(job,id,attempted)=>checkSignatureSteps(job,id,spec,attempted);
export const fetchZendSignatureOrigin=(id,producer=zendProducerFor(id))=>fetchSignatureOrigin(id,producer,spec);

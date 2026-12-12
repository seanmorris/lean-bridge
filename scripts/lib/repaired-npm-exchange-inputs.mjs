/** @file Pin authored projects and public callers, independently of the release archive hashes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const inputs={
	ticket: "84b804a27a51131a2d8e30152c47d7aab1df8e9054d497eac23826c356a3f029"
	, tariff: "f65a0c02157f4c95487cad3fdac0da5c5d7be6c59ed9fbb8f887d08b9ebd2689"
	, "application-callbacks": "3a230fd18079202030d49b8eb0b73ff554a1ff3c23a778340f702ee5b12f9cd5"
};
/**
 * Select one immutable release; legacy invocations have no mode argument.
 *
 * @param argv - Positional arguments after the script name.
 */
export function exchangeTarget(argv)
{
	const [flag,...rest]=argv,products={"--repair": workshopPackageProduct,"--successor": successorNpmProduct};
	if(Object.hasOwn(products,flag))return {args: rest,candidate: products[flag],repair: flag==="--repair"};
	assert.ok(flag&&!flag.startsWith("--"));return {args: argv,candidate: corpusCandidate,repair: false};
}
/**
 * Check the ordinary and reviewed source identities and the exact caller source set before compilation.
 *
 * @param suite - Ticket, Tariff, or the application callback variant of Tariff.
 * @param facts - Reconstructed source trees, public programs and any original Ticket inputs.
 */
export function checkExchangeInputs(suite,facts)
{
	assert.ok(Object.hasOwn(inputs,suite));const digest=sha256(canonicalJson(facts));assert.equal(digest,inputs[suite],suite+" inputs");return digest;
}

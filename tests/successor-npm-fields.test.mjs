/** @file Field controls check that the Lean author and JS caller are product inputs; strict TS belongs to the verifier. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,fieldPackages,successorNpmProduct} from "../scripts/lib/candidate-npm-corpus.mjs";
import {checkFieldBuilds,frozenFieldVerifier,npmFieldInputs} from "../scripts/lib/successor-npm-fields.mjs";

const blob=p=>readFileSync(new URL("../"+p,import.meta.url));
test("each public field suite binds its own caller sources without expecting verifier fixtures in the product",async()=>{
	const rows=new Set();
	for(const pkg of Object.keys(fieldPackages))
	{
		const paths=[],inputs=await npmFieldInputs(pkg,p=>{paths.push(p);return blob(p);});
		assert.equal(paths.length,2);assert.match(paths[0],/^tests\/fixtures\/.+-consumers\/npm\.mjs$/u);
		assert.ok(paths[1].startsWith("tests/fixtures/onboarding/npm-"+pkg+"/"));
		assert.equal(inputs.sources.caller,sha256(inputs.original));assert.equal(inputs.sources.author,sha256(blob(paths[1])));
		assert.equal(inputs.sources.typed,sha256(blob("tests/fixtures/candidate-npm-consumers/"+pkg+".ts")));
		rows.add(inputs.sources.typed);
	}
	assert.equal(rows.size,5);
	await assert.rejects(npmFieldInputs("records",blob));
	await assert.rejects(npmFieldInputs("lists",p=>p.endsWith(".mjs")?blob("tests/fixtures/alias-consumers/npm.mjs"):blob(p)),/Missing installed lists field comparison/u);
});
test("successor field jobs reject sibling suites, historical comparisons, mixed builds and partial failures",()=>{
	const options={pkg: "compounds",verifier: "a".repeat(40),builds: [{path: "ordinary-source"},{path: "reviewed-ir"}]};
	const c={candidate: successorNpmProduct,verifier: options.verifier,results: {compounds: options.builds},failures: []};
	checkFieldBuilds(c,options);
	for(const bad of [{...c,results: {...c.results,lists: []}},{...c,results: {compounds: options.builds.slice(1)}},{...c,failures: ["compounds/second"]},{...c,verifier: frozenFieldVerifier},{...c,candidate: corpusCandidate}])
		assert.throws(()=>checkFieldBuilds(bad,options));
	const old={candidate: corpusCandidate,verifier: frozenFieldVerifier,failures: [],results: Object.fromEntries(Object.keys(fieldPackages).map(k=>[k,k==="compounds"?options.builds:[]]))};
	checkFieldBuilds(old,{...options,frozen: true,verifier: frozenFieldVerifier});
	assert.throws(()=>checkFieldBuilds(old,{...options,verifier: frozenFieldVerifier}));
});

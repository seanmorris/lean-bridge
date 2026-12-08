/** @file Recheck exact original handoffs and run the supplemental strict TypeScript callback boundary suites. */
import assert from "node:assert/strict";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { checkCorpusBuild,corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { runStrictNpmCaller } from "./lib/candidate-ts-records.mjs";

const [verifier,id,previous,output,...extra] = process.argv.slice(2);
assert.ok(previous && output && !extra.length);
const {root,extracted,hostedRun} = await openCorpusUpload("npm-corpus",verifier,id,output,join(previous,"artifact.zip"));
try
{
	const original = JSON.parse(await readFile(join(previous,"acceptance.json")));
	assert.equal(original.scope,"npm-primitive-collection-first-batch"); assert.equal(original.candidate,corpusCandidate);
	assert.equal(original.verifier,verifier); assert.deepEqual(original.hosted,hostedRun);
	const results = {};
	for(const [fixture,pkg] of [["callables","callables"],["structured-callables","structured"]])
	{
		results[fixture] = [];
		for(const pass of ["first","second"])
		{
			const actual = await checkCorpusBuild(join(extracted.root,fixture,pass),fixture);
			assert.deepEqual(actual,original.results[fixture]);
		}
		for(const row of original.results[fixture])
		{
			const r = await runStrictNpmCaller(join(extracted.root,fixture,"first","npm",row.path),pkg);
			assert.deepEqual([r.receiptSha256,r.component,r.runtime],[row.receipt,row.component,row.runtime]);
			results[fixture].push({path: row.path,...r});
		}
	}
	const receipt = canonicalJson({schemaVersion: 1,scope: "installed-strict-typescript-callbacks",candidate: corpusCandidate,verifier,hosted: hostedRun,results});
	await writeFile(join(root,"acceptance.json"),receipt,{flag: "wx"});
	console.log("Strict callback boundaries passed on four original handoffs: "+sha256(receipt));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

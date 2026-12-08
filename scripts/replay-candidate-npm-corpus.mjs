/** @file Authenticate one hosted corpus upload before independently checking both builds and author routes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { checkCorpusBuild,corpusCandidate,npmBatches } from "./lib/candidate-npm-corpus.mjs";

const [verifier,id,output,lane="npm-corpus",...extra] = process.argv.slice(2);
assert.ok(output && !extra.length && Object.hasOwn(npmBatches,lane));
const {root,extracted,hostedRun} = await openCorpusUpload(lane,verifier,id,output);
try
{
	const gitFile = path=>execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+path],{encoding: "utf8"});
	const results = {}, originals = {};
	for(const fixture of Object.keys(npmBatches[lane]))
	{
		const sources = {
			callables: ["onboarding/callables/Callables.lean","callable-consumers/Npm.lean"]
			, "structured-callables": ["onboarding/structured-callables/Structured.lean","structured-callable-consumers/Npm.lean"]
			, records: ["onboarding/npm-records/Records.lean"]
			, ...Object.fromEntries(["Lists","Compounds","Aliases","Variants","Recursive"].map(name=>[name.toLowerCase(),["onboarding/npm-"+name.toLowerCase()+"/"+name+".lean"]]))
		};
		const callers = {
			callables: ["callable-consumers/npm.mjs"]
			, "structured-callables": ["callable-consumers/npm.mjs","structured-callable-consumers/npm.mjs"]
			, records: ["record-consumers/npm.mjs"]
			, lists: ["list-consumers/npm.mjs"],compounds: ["compound-consumers/npm.mjs"]
			, aliases: ["alias-consumers/npm.mjs"]
			, variants: ["variant-consumers/npm.mjs"]
			, recursive: ["recursive-consumers/npm.mjs"]
		};
		originals[fixture] = {};
		for(const pass of ["first","second"])
		{
			const folder = join(extracted.root,fixture,pass);
			const rows = await checkCorpusBuild(folder,fixture);
			for(const row of rows)
			{
				assert.equal(row.sourceSha256,sha256(sources[fixture].map(gitFile).join("\n")));
				assert.equal(row.consumerSha256,sha256(callers[fixture].map(gitFile).join("\n")));
			}
			originals[fixture][pass] = {tap: sha256(await readFile(join(folder,"run.tap"))),report: sha256(await readFile(join(folder,"npm/report.json")))};
			if(pass==="first") results[fixture] = rows; else assert.deepEqual(rows,results[fixture]);
		}
	}
	const expected = {candidate: corpusCandidate,verifier,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(expected));
	const scope = lane==="npm-fields" ? "npm-collection-fields" : "npm-primitive-collection-first-batch";
	const raw = canonicalJson({schemaVersion: 1,scope,...expected,hosted: hostedRun,originals});
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Replayed "+Object.keys(results).length+" fixtures; receipt SHA-256 "+sha256(raw));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

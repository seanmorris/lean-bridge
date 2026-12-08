/** @file Run the supplemental strict TS client on the authenticated, unmodified records tarballs. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { checkCorpusBuild,corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { runStrictRecordCaller } from "./lib/candidate-ts-records.mjs";

const [verifier,id,zip,output,...extra] = process.argv.slice(2);
assert.ok(zip && output && !extra.length);
const {root,extracted,hostedRun} = await openCorpusUpload("npm-corpus",verifier,id,output,zip);
try
{
	const gitFile = path=>execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+path]);
	const originals = {}, routes = [];
	for(const pass of ["first","second"])
	{
		const folder = join(extracted.root,"records",pass);
		const rows = await checkCorpusBuild(folder,"records");
		for(const row of rows)
		{
			assert.equal(row.sourceSha256,sha256(gitFile("onboarding/npm-records/Records.lean")));
			assert.equal(row.consumerSha256,sha256(gitFile("record-consumers/npm.mjs")));
		}
		originals[pass] = rows;
	}
	assert.deepEqual(originals.second,originals.first);
	// The archives agree byte-for-byte across builds. Install each distinct route once.
	for(const row of originals.first)
	{
		const r = await runStrictRecordCaller(join(extracted.root,"records","first","npm",row.path));
		assert.deepEqual([r.receiptSha256,r.component,r.runtime],[row.receipt,row.component,row.runtime]);
		routes.push({path: row.path,...r});
	}
	const raw = canonicalJson({schemaVersion: 1,scope: "installed-strict-typescript-records",candidate: corpusCandidate,verifier,hosted: hostedRun,routes});
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Strict TypeScript executed both record packages: "+sha256(raw));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

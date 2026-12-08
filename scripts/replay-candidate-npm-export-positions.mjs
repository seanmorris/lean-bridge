/** @file Match the direct arguments/results actually exercised by public callers to their shipped signatures. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { checkCorpusBuild,corpusCandidate,corpusPackages } from "./lib/candidate-npm-corpus.mjs";
import { exportGroups,inspectExportPositions } from "./lib/candidate-npm-export-positions.mjs";

const [verifier,id,zip,output,...extra] = process.argv.slice(2);
assert.ok(output && !extra.length);
const dir = new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url);
const pins = JSON.parse(await readFile(new URL("ledger.json",dir))).npmDirectCorpus;
const load = async key=>{
	const raw = await readFile(new URL(key+".json",dir)); assert.equal(sha256(raw),pins[key]); return JSON.parse(raw);
};
const base = await load("npm-direct-corpus"), typed = await load("npm-strict-callbacks");
const {root,extracted,hostedRun} = await openCorpusUpload("npm-corpus",verifier,id,output,zip);
try
{
	for(const receipt of [base,typed])
	{
		assert.equal(receipt.candidate,corpusCandidate); assert.equal(receipt.verifier,verifier);
		assert.deepEqual(receipt.hosted,hostedRun);
	}
	const results = {};
	const callers = new URL("../tests/fixtures/candidate-npm-consumers/",import.meta.url);
	const helper = sha256(await readFile(new URL("callback-check.ts",callers)));
	for(const fixture of Object.keys(exportGroups))
	{
		const [pkg] = corpusPackages[fixture], tsConsumer = sha256(await readFile(new URL(pkg+".ts",callers)));
		const sources = ["callable-consumers/npm.mjs",...fixture==="callables" ? [] : ["structured-callable-consumers/npm.mjs"]];
		const jsConsumer = sha256(sources.map(p=>execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+p],{encoding: "utf8"})).join("\n"));
		for(const pass of ["first","second"])
		{
			const folder = join(extracted.root,fixture,pass), rows = await checkCorpusBuild(folder,fixture), signatures = [];
			assert.deepEqual(rows,base.results[fixture]); assert.equal(sha256(await readFile(join(folder,"npm/report.json"))),base.originals[fixture][pass].report);
			for(const [i,row] of rows.entries())
			{
				const s = typed.results[fixture][i], handoff = join(folder,"npm",row.path);
				const {package: {archive}} = JSON.parse(await readFile(join(handoff,"component-package-receipt.json")));
				assert.deepEqual([row.path,row.component,row.consumerSha256,tsConsumer,helper],[s.path,s.component,jsConsumer,s.sourceSha256,s.helper]);
				const entry = name=>execFileSync("tar",["-xOzf",join(handoff,archive),"package/"+name],{maxBuffer: 8<<20});
				const ir = entry("metadata/binding-ir.json"), declarations = entry("index.d.ts");
				assert.equal(sha256(declarations),s.declarationsSha256);
				const exports = inspectExportPositions(JSON.parse(ir),declarations.toString(),fixture);
				for(const e of exports) assert.ok(s.result.some(o=>o.name===e.shape && o.valid>=2 && o.invalidInput && o.invalidReply));
				signatures.push({path: row.path,component: row.component,ir: sha256(ir),declarations: sha256(declarations),jsConsumer,tsConsumer,exports});
			}
			if(pass==="first") results[fixture] = signatures; else assert.deepEqual(results[fixture],signatures);
		}
	}
	const receipt = canonicalJson({schemaVersion: 1,scope: "npm-export-positions",candidate: corpusCandidate,hostedZip: hostedRun.artifact.sha256,results});
	await writeFile(join(root,"acceptance.json"),receipt,{flag: "wx"});
	console.log("Direct export positions verified: "+sha256(receipt));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

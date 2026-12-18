/** @file Replay strict installed field callers and bind the observed members to the original component tarballs. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { checkCorpusBuild,corpusCandidate,fieldPackages } from "./lib/candidate-npm-corpus.mjs";
import { checkJsFieldComparisons,inspectFieldPositions } from "./lib/candidate-npm-field-positions.mjs";
import { runStrictNpmCaller } from "./lib/candidate-ts-records.mjs";

const [verifier,id,previous,output,...extra] = process.argv.slice(2);
assert.ok(previous && output && !extra.length);
const {root,extracted,hostedRun} = await openCorpusUpload("npm-fields",verifier,id,output,join(previous,"artifact.zip"));
try
{
	const raw = await readFile(join(previous,"acceptance.json")), original = JSON.parse(raw);
	assert.equal(original.scope,"npm-collection-fields"); assert.equal(original.candidate,corpusCandidate);
	assert.equal(original.verifier,verifier); assert.deepEqual(original.hosted,hostedRun); assert.deepEqual(original.failures,[]);
	const results = {}, failures = [];
	for(const pkg of Object.keys(fieldPackages))
	{
		results[pkg] = [];
		try
		{
			const folder={lists: "list",compounds: "compound",aliases: "alias",variants: "variant",recursive: "recursive"}[pkg];
			const caller=execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+folder+"-consumers/npm.mjs"],{encoding: "utf8"});
			checkJsFieldComparisons(pkg,caller);
			for(const r of original.results[pkg]) assert.equal(sha256(caller),r.consumerSha256);
			for(const pass of ["first","second"])
			{
				const build = join(extracted.root,pkg,pass);
				const actual = await checkCorpusBuild(build,pkg); assert.deepEqual(actual,original.results[pkg]);
				assert.equal(sha256(await readFile(join(build,"npm/report.json"))),original.originals[pkg][pass].report);
			}
		}
		catch(error)
		{ failures.push(pkg+": "+error.message); continue; }
		for(const row of original.results[pkg])
		{
			try
			{
				const dir = join(extracted.root,pkg,"first","npm",row.path), typed = await runStrictNpmCaller(dir,pkg);
				assert.deepEqual([typed.receiptSha256,typed.component,typed.runtime],[row.receipt,row.component,row.runtime]);
				const archive = JSON.parse(await readFile(join(dir,"component-package-receipt.json"))).package.archive;
				const ir = execFileSync("tar",["-xOzf",join(dir,archive),"package/metadata/binding-ir.json"],{maxBuffer: 8<<20});
				const fields = inspectFieldPositions(pkg,JSON.parse(ir));
				assert.deepEqual(typed.result.map(o=>[o.shape,o.field,o.method]),fields.map(o=>[o.shape,o.field,o.method]));
				results[pkg].push({path: row.path,ir: sha256(ir),fields,...typed});
				console.log(pkg,row.path,"installed and checked");
			}
			catch(error)
			{ failures.push(pkg+"/"+row.path+": "+error.message+" "+(error.stdout??"")); }
		}
	}
	assert.deepEqual(failures,[],"Field verification failed:\n"+failures.join("\n"));
	const receipt = canonicalJson({schemaVersion: 1,scope: "npm-installed-collection-fields",candidate: corpusCandidate,verifier,hosted: hostedRun,base: sha256(raw),results});
	await writeFile(join(root,"acceptance.json"),receipt,{flag: "wx"});
	console.log("Verified installed TypeScript field calls and shipped field identities: "+sha256(receipt));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

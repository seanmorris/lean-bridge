/** @file Controls for the original installed record callers; historical inputs do not qualify candidate rows. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,resolve } from "node:path";
import test from "node:test";
import { collectionHosts,installedCollectionCalls } from "../../scripts/lib/candidate-installed-collections.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p]);
test("the hosted sparse verifier contains every tracked static import of the installed-field producer",async()=>{
	const workflow=await readFile(".github/workflows/candidate-installed-fields.yml","utf8");
	const roots=workflow.match(/path: verifier[\s\S]*?sparse-checkout: \|\n((?: {12}[^\n]+\n)+)/u)[1].trim().split(/\s+/u);
	const {relative,dirname}=await import("node:path"),seen=new Set();
	/**
	 * Follow repo-relative modules from the producer into its fixture helpers.
	 *
	 * @param file - Repository-relative module name.
	 */
	async function walk(file)
	{
		if(seen.has(file)) return;seen.add(file);assert.ok(roots.some(p=>file.startsWith(p+"/")),file);
		const code=await readFile(file,"utf8");
		for(const m of code.matchAll(/(?:^import[^;\n]*?from |^export[^;\n]*?from |import\()["'](\.[^"']+\.mjs)["']/gmu))
			await walk(relative(".",resolve(dirname(file),m[1])));
	}
	await walk("scripts/run-candidate-c-family-corpus.mjs");assert.ok(seen.has("tests/fixtures/type-corpus/cases.mjs"));
});
for(const host of Object.keys(collectionHosts)) test(host+" requires the original public record caller and the relocated release",()=>{
	const {executions}=JSON.parse(original("docs/evidence/"+host+"-collections-20260922.json"));assert.equal(executions.length,2);
	for(const row of executions)
	{
		const result=installedCollectionCalls(row,host);assert.equal(result.length,host==="python" ? 3 : 1);
		const bad=structuredClone(row);bad.sourceRemovedBeforeInstallation=false;assert.throws(()=>installedCollectionCalls(bad,host));
		const caller=structuredClone(row);
		if(host==="dotnet") caller.publicCallerSha256="";
		else if(host==="rust") caller.publicTypes.consumerSha256="";
		else if(host==="ruby") caller.consumerSha256="";
		else caller.installations[0].sourceHashes["python.py"]="";
		assert.throws(()=>installedCollectionCalls(caller,host));
		const offline=structuredClone(row);(host==="python" ? offline.installations[1] : offline).offlineInstall=false;assert.throws(()=>installedCollectionCalls(offline,host));
		if(host==="python")
		{const wrong=structuredClone(row);wrong.installations[2]=wrong.installations[1];assert.throws(()=>installedCollectionCalls(wrong,host));}
	}
});
test("staging observes exactly four reviewed copied-record tests without altering the candidate programs",async t=>{
	for(const host of Object.keys(collectionHosts))
	{
		const tmp=await mkdtemp(join(tmpdir(),"lb-record-staging-"));t.after(()=>rm(tmp,{recursive: true,force: true}));
		const name=host+"-collections.test.mjs",staged=await stageObservedPackageTest(resolve("."),name,tmp,join(tmp,"evidence"));
		assert.deepEqual(await readFile(staged),original("tests/"+name));
	}
	for(const name of ["php-collections.test.mjs","some-collections.test.mjs","python-collections-extra.test.mjs"])
		await assert.rejects(stageObservedPackageTest(".",name,"missing","missing"));
});

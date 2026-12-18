/** @file Authenticate Maven uploads, compare both builds and reconstruct each downstream client's identity. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { checkJvmCorpusBuild,jvmFixtures } from "./lib/candidate-jvm-corpus.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { structuredExampleSource } from "./lib/candidate-jvm-doc-example.mjs";

const [verifier,id,candidateDir,output,mode="jvm-corpus",zip,...extra] = process.argv.slice(2);
assert.ok(candidateDir && output && !extra.length);
assert.ok(["jvm-corpus","jvm-structured","jvm-partial-48000637237"].includes(mode));
const partial = mode==="jvm-partial-48000637237";
const cwd = await realpath(candidateDir), git = (...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
assert.equal(git("status","--porcelain","--untracked-files=no").toString(),"");
const {root,extracted,hostedRun} = await openCorpusUpload(partial ? "jvm-corpus" : mode,verifier,id,output,zip,partial);
try
{
	const results = {}, originals = {}, tools = {};
	const log = corpusApi("jobs/"+hostedRun.job.id+"/logs");
	const lines = stripVTControlCharacters(log.toString()).split(/\r?\n/u).map(l=>l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /u,""));
	for(const [key,pattern] of [
		["lean",/^Lean \(version 4\.32\.2, .*commit f3b06c705e6c85f5314019d5d3baab0fec5b580c[,)]/u]
		, ["glibc",/^ldd \(Ubuntu GLIBC [^)]+\) 2\.\d+$/u]
	]) {
		const hits = [...new Set(lines.filter(l=>pattern.test(l)))];
		assert.equal(hits.length,1,"Missing or ambiguous "+key+" measurement"); [tools[key]] = hits;
	}
	assert.ok(Number(tools.glibc.match(/2\.(\d+)$/u)[1])>=38);
	const consumers = {
		callables: ["callable","jvmCallableConsumer"]
		, compounds: ["compound","jvmCompoundConsumer"]
		, "structured-callables": ["structured-callable","jvmStructuredCallableConsumer"]
	};
	const chosen = partial ? ["callables","compounds"] : mode==="jvm-structured" ? ["structured-callables"] : Object.keys(jvmFixtures);
	const comparisonRaw = await readFile(join(extracted.root,"comparison.json"),"utf8");
	const {failures} = JSON.parse(comparisonRaw); let diagnostic;
	if(partial)
	{
		assert.equal(failures.length,1); assert.match(failures[0],/^structured-callables\/first: Command failed: .*\/tests\/jvm-structured-callables\.test\.mjs$/u);
		const failed = join(extracted.root,"structured-callables","first"), tap = await readFile(join(failed,"run.tap"),"utf8");
		assert.deepEqual(tap.match(/^not ok .+$/gmu),["not ok 1 - "+jvmFixtures["structured-callables"][4]]);
		assert.match(tap,/# pass 0\n# fail 1\n/u); assert.match(tap,/src\/StructuredExample.java:1: error: implicitly declared classes/u);
		assert.ok(tap.includes("var row = new TariffInput")); assert.ok(log.includes("var row = new TariffInput"));
		assert.equal(await readFile(join(failed,"test.sha256"),"utf8"),sha256(git("show",corpusCandidate+":tests/jvm-structured-callables.test.mjs"))+"\n");
		await assert.rejects(access(join(failed,"report.json")),{code: "ENOENT"});
		await assert.rejects(access(join(failed,"../second")),{code: "ENOENT"});
		diagnostic = {excluded: "structured-callables",stage: "first/ordinary-source/java",failedTapSha256: sha256(tap),reason: "not-the-named-documentation-example"};
	}
	else assert.deepEqual(failures,[]);
	for(const fixture of chosen)
	{
		const [helper,key] = consumers[fixture];
		const module = await import(pathToFileURL(join(cwd,"tests/helpers/jvm-"+helper+"-fixture.mjs")).href);
		const testHash = sha256(git("show",corpusCandidate+":tests/jvm-"+fixture+".test.mjs"));
		originals[fixture] = {};
		for(const pass of ["first","second"])
		{
			const folder = join(extracted.root,fixture,pass);
			const actual = await checkJvmCorpusBuild(folder,fixture);
			assert.equal(await readFile(join(folder,"test.sha256"),"utf8"),testHash+"\n");
			const raw = await readFile(join(folder,"report.json"));
			for(const row of JSON.parse(raw).reports)
			{
				let source = module[key](row.profile);
				if(row.profile==="kotlin" && fixture!=="structured-callables")
					source = source.replace("fun main() {","fun main() {\n    checkKotlinMetadata()");
				assert.equal(row.jvm.consumerSourceSha256,sha256(source),"Wrong original JVM caller for "+fixture+"/"+row.profile);
				if(mode==="jvm-structured")
				{
					const text = structuredExampleSource(git("show",corpusCandidate+":docs/consume/"+row.profile+".md").toString(),row.profile);
					assert.deepEqual(row.jvm.documentation,[{id: "structured-callback-example",sourceSha256: sha256(text),stdout: "copied\nfalse\n2\n",archiveSha256: row.jvm.archiveSha256,sourceFreeExecution: true,runtimeOnlyExecution: true,normalExitCleanup: true}]);
				}
				for(const [name,value] of Object.entries({java: row.jvm.javaVersion,maven: row.jvm.mavenVersion,kotlin: row.jvm.kotlin?.version}))
				{
					if(!value) continue;
					const line = stripVTControlCharacters(value).split("\n")[0];
					assert.ok(lines.includes(line),"Unconfirmed tool: "+line);
					if(name in tools) assert.equal(tools[name],line); else tools[name] = line;
				}
			}
			originals[fixture][pass] = {test: testHash,report: sha256(raw),tap: sha256(await readFile(join(folder,"run.tap")))};
			if(pass==="first") results[fixture] = actual; else assert.deepEqual(actual,results[fixture]);
		}
	}
	const comparison = {candidate: corpusCandidate,verifier,results,failures};
	assert.equal(comparisonRaw,canonicalJson(comparison));
	await writeFile(join(root,"job.log"),log,{flag: "wx"});
	const scope = partial ? "partial-jvm-callables-compounds" : mode==="jvm-structured" ? "direct-jvm-structured" : "direct-jvm-corpus";
	const raw = canonicalJson({schemaVersion: 1,scope,...comparison,...diagnostic ? {diagnostic} : {},hosted: hostedRun,tools,originals,logSha256: sha256(log)});
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Authenticated both builds, both routes and both JVM callers: "+sha256(raw));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

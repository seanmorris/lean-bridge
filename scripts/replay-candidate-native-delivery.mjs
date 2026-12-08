/** @file Authenticate the original native Pulse upload and recheck every retained archive and caller. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { checkNativeDeliveryBuild,compareNativeDelivery,nativeDeliveryTests } from "./lib/candidate-native-delivery.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [verifier,id,output,...extra] = process.argv.slice(2);
assert.ok(output && !extra.length);
const {root,extracted,hostedRun} = await openCorpusUpload("native-delivery",verifier,id,output);
try
{
	const original = path=>execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+path]);
	const pairs = {}, originals = {};
	for(const host of Object.keys(nativeDeliveryTests))
	{
		pairs[host] = {}; originals[host] = {};
		for(const pass of ["first","second"])
		{
			const folder = join(extracted.root,host,pass), hashes = {};
			pairs[host][pass] = await checkNativeDeliveryBuild(folder,host,original);
			const records = ["acceptance.json","binding-ir.json","host-export-evidence.json","package-set-receipt.json"];
			const both = ["ordinary","reviewed"].flatMap(route=>records.map(f=>route+"/"+f));
			for(const path of ["build.tap","replay.tap",...both])
				hashes[path] = sha256(await readFile(join(folder,path)));
			originals[host][pass] = hashes;
		}
	}
	const results = compareNativeDelivery(pairs);
	const expected = {candidate: corpusCandidate,results,failures: []};
	assert.equal(await readFile(join(extracted.root,"comparison.json"),"utf8"),canonicalJson(expected));
	const log = corpusApi("jobs/"+hostedRun.job.id+"/logs");
	const lines = log.toString().split(/\r?\n/u).map(s=>s.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /u,""));
	const tools = {};
	for(const [key,pattern] of [
		["lean",/^Lean \(version 4\.32\.2, .*commit f3b06c705e6c85f5314019d5d3baab0fec5b580c[,)]/u]
		, ["node",/^v22\.\d+\.\d+$/u]
		, ["glibc",/^ldd \(Ubuntu GLIBC [^)]+\) 2\.\d+$/u]
	]) {
		const matches = [...new Set(lines.filter(line=>pattern.test(line)))];
		assert.equal(matches.length,1,"Missing or ambiguous "+key+" measurement"); [tools[key]] = matches;
	}
	assert.ok(Number(tools.glibc.match(/2\.(\d+)$/u)[1])>=38);
	for(const row of results.c) for(const line of [row.compiler,row.cmake]) assert.ok(lines.includes(line),"Unconfirmed tool: "+line);
	await writeFile(join(root,"job.log"),log,{flag: "wx"});
	const raw = canonicalJson({schemaVersion: 1,scope: "native-pulse-delivery",...expected,verifier,hosted: hostedRun,tools,logSha256: sha256(log),originals});
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"});
	console.log("Replayed the native delivery upload; receipt SHA-256 "+sha256(raw));
}
finally
{
	await rm(extracted.root,{recursive: true,force: true});
}

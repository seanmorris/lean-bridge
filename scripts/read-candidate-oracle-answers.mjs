/** @file Extract independently usable Lean answers from the four already accepted original native executions per route. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,stat } from "node:fs/promises";
import { resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCases,corpusLibraries } from "../tests/fixtures/type-corpus/cases.mjs";
import { validateCorpusObservation } from "../tests/helpers/type-corpus.mjs";
import { archiveDigest,oracleProfiles,oracleRoutes } from "./lib/candidate-oracle-handoff.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [zip,...extra]=process.argv.slice(2); assert.ok(zip && !extra.length);
const original=resolve(zip),dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url);
const bytes=await readFile(new URL("native-oracle-corpus.json",dir)),base=JSON.parse(bytes);
const ledger=JSON.parse(await readFile(new URL("ledger.json",dir)));
assert.deepEqual([sha256(bytes),ledger.candidate,base.candidate],[ledger.nativeOracle.sha256,corpusCandidate,corpusCandidate]);
const a=base.hosted.artifact; assert.equal((await stat(original)).size,a.bytes); assert.equal(await archiveDigest(original),a.sha256);
assert.equal(a.apiDigest,"sha256:"+a.sha256);
const answers={},inputs={};
for(const l of corpusLibraries)
{
	const cases=corpusCases(l);
	for(const path of oracleRoutes)
	{
		const key=l.id+"/"+path,[pin,...more]=base.accepted.filter(r=>r.library===l.id && r.route===path); assert.ok(pin && !more.length);
		const raw=execFileSync("unzip",["-p",original,key+"/runs.json"],{maxBuffer: 20<<20}); assert.equal(sha256(raw),pin.runs);
		const runs=JSON.parse(raw); assert.deepEqual(runs.map(r=>r.profile),oracleProfiles);
		for(const r of runs)
		{
			assert.deepEqual([r.library,r.path,r.oracleEvidence.resultSha256],[l.id,path,pin.oracle]);
			assert.equal(sha256(canonicalJson(r.oracle)),pin.oracle); validateCorpusObservation(l,cases,r.oracle,r.observation);
			if(Object.hasOwn(answers,l.id)) assert.deepEqual(answers[l.id],r.oracle); else answers[l.id]=r.oracle;
		}
		inputs[key]=pin.runs;
	}
}
process.stdout.write(canonicalJson({schemaVersion: 1,candidate: corpusCandidate,receipt: sha256(bytes),upload: a.id,inputs,answers}));

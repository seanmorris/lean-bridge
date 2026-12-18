/** @file Replay six actual installed releases and their downstream TypeScript clients from one original ZIP. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkCorpusBuild,corpusCandidate,corpusPackages} from "./lib/candidate-npm-corpus.mjs";
import {inspectExportPositions} from "./lib/candidate-npm-export-positions.mjs";
import {runStrictResolvedNpmCaller} from "./lib/candidate-ts-records.mjs";
import {installSuccessorNpmByName} from "./lib/successor-npm-name-install.mjs";
import {npmCorpusClaims,repairedNpmLane,successorNpmLane} from "./lib/successor-npm-corpus.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {compareNpmCorpusDeliveries} from "./lib/repaired-npm-corpus-parity.mjs";

const [out,mode,...extra]=process.argv.slice(2);assert.ok(out&&(!mode||["--frozen-control","--repair"].includes(mode))&&!extra.length);
const repair=mode==="--repair",frozen=mode==="--frozen-control";
const lane=repair?repairedNpmLane:frozen?{...successorNpmLane,artifactProduct: corpusCandidate,tag: "npm-corpus",run: 47994394749,job: 147234100342,verifier: "46d9e4f0890cb86e0ba2f980d8dcb4d7cb8b6c39",title: "Installed primitive callbacks, structured callbacks and record fields"}:successorNpmLane;
const {a,log,job,run}=singleSuccessorUpload(lane),candidate=lane.artifactProduct,verifier=lane.verifier;
const hosted={runId: run.id,runAttempt: run.run_attempt,workflow: run.path,job: {id: job.id,name: job.name},artifact: {id: a.id,name: a.name,bytes: a.size_in_bytes,apiDigest: a.digest,sha256: a.digest.slice(7)},log: sha256(log)};
const cwd=fileURLToPath(new URL("..",import.meta.url)),file=p=>execFileSync("git",["show",candidate+":tests/fixtures/"+p],{cwd,encoding: "utf8"});
const sourceHashes=list=>sha256(list.map(file).join("\n")),prefix="onboarding/";
const fixtureFiles={
	callables: [[prefix+"callables/Callables.lean","callable-consumers/Npm.lean"],["callable-consumers/npm.mjs"]]
	, "structured-callables": [[prefix+"structured-callables/Structured.lean","structured-callable-consumers/Npm.lean"],["callable-consumers/npm.mjs","structured-callable-consumers/npm.mjs"]]
	, records: [[prefix+"npm-records/Records.lean"],["record-consumers/npm.mjs"]]
};
const documents=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	const docs={},results={},originals={},signatures={},strict={};
	for(const [fixture,[pkg]] of Object.entries(corpusPackages))
	{
		originals[fixture]={};strict[fixture]=[];
		for(const pass of ["first","second"])
		{
			const dir=join(root,fixture,pass),report=await readFile(join(dir,"npm/report.json"));
			const rows=await checkCorpusBuild(dir,fixture),raw=JSON.parse(report);assert.equal(canonicalJson(raw),report.toString());
			if(pass==="first")
			{results[fixture]=rows;docs["npm-report-"+fixture]=raw;}
			else
			{assert.deepEqual(results[fixture],rows);assert.deepEqual(docs["npm-report-"+fixture],raw);}
			originals[fixture][pass]={tap: sha256(await readFile(join(dir,"run.tap"))),report: sha256(report)};
			const [author,client]=fixtureFiles[fixture].map(sourceHashes);
			for(const row of rows)assert.deepEqual([row.sourceSha256,row.consumerSha256],[author,client]);
		}
		for(const row of results[fixture])
		{
			const dir=join(root,fixture,"first/npm",row.path),receipt=JSON.parse(await readFile(join(dir,"component-package-receipt.json")));
			const typed=await runStrictResolvedNpmCaller(dir,pkg,installSuccessorNpmByName);
			assert.deepEqual([typed.component,typed.runtime,typed.receiptSha256],[row.component,row.runtime,row.receipt]);
			strict[fixture].push({path: row.path,...typed});
			if(fixture==="records")continue;
			const files=readClosedPackageTarGz(await readFile(join(dir,receipt.package.archive)),{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
			const ir=files.get("metadata/binding-ir.json"),types=files.get("index.d.ts"),api=inspectExportPositions(JSON.parse(ir),types.toString(),fixture);
			assert.equal(sha256(types),typed.declarationsSha256);
			assert.equal(typed.sourceSha256,sha256(await readFile(join(cwd,"tests/fixtures/candidate-npm-consumers",pkg+".ts"))));
			assert.equal(typed.helper,sha256(await readFile(join(cwd,"tests/fixtures/candidate-npm-consumers/callback-check.ts"))));
			(signatures[fixture]??=[]).push({path: row.path,component: row.component,ir: sha256(ir),declarations: sha256(types),jsConsumer: row.consumerSha256,tsConsumer: typed.sourceSha256,exports: api});
		}
	}
	const expected={candidate,verifier,results,failures: []};
	assert.equal(await readFile(join(root,"comparison.json"),"utf8"),canonicalJson(expected));
	docs["npm-direct-corpus"]={schemaVersion: 1,scope: "npm-primitive-collection-first-batch",...expected,hosted,originals};
	docs["npm-strict-records"]={schemaVersion: 1,scope: "installed-strict-typescript-records",candidate,verifier,hosted,routes: strict.records};
	delete strict.records;
	docs["npm-strict-callbacks"]={schemaVersion: 1,scope: "installed-strict-typescript-callbacks",candidate,verifier,hosted,results: strict};
	docs["npm-export-positions"]={schemaVersion: 1,scope: "npm-export-positions",candidate,hostedZip: a.digest.slice(7),results: signatures};
	return docs;
});
const positions=npmCorpusClaims({documents},lane);
const scope=repair?"repaired-npm-original-corpus-before-named-clients":frozen?"frozen-npm-control-no-successor-credit":"successor-npm-installed-corpus";
const receipt={scope,product: candidate,verifier,hosted,documents,positions};
if(repair)
{
	const path="docs/evidence/successor-c601940/npm-corpus-hosted.json";
	const earlier=await readFile(join(cwd,path)).catch(error=>{
		if(error.code!=="ENOENT")throw error;return execFileSync("git",["show","HEAD:"+path],{cwd,maxBuffer: 4<<20});
	});
	receipt.comparison=compareNpmCorpusDeliveries(earlier,receipt);
}
await writeFile(resolve(out),canonicalJson(receipt),{flag: "wx"});
console.log(scope,positions.length,"observed positions; strict TS resolved the runtime transitively on all six installs");

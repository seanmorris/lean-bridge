/** @file Authenticate both original Actions runs, re-open each named release, and replay JS and strict TS locally. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkCorpusBuild,corpusPackages,npmCorpusClients} from "./lib/candidate-npm-corpus.mjs";
import {npmContractArchive} from "./lib/candidate-npm-contracts.mjs";
import {runDependentConsumers} from "./lib/candidate-dependent-install.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {repairedNpmLane} from "./lib/successor-npm-corpus.mjs";
import {repairedNpmClientPositions} from "./lib/repaired-npm-client-observations.mjs";

const [checkout,parentPath,runId,jobId,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);for(const id of [runId,jobId])assert.ok(/^[1-9]\d*$/u.test(id)&&Number.isSafeInteger(Number(id)));
assert.deepEqual([Number(runId),Number(jobId)],[48965325938,150603676028],"Select the first repaired by-name npm job");
const producer=repairedNpmLane,verifier="f0444189af20b2c3f46546c3be2188b5f5b17cf1",product=producer.artifactProduct;
const child={
	artifactProduct: product
	, verifier
	, run: Number(runId)
	, job: Number(jobId)
	, only: "npm-corpus-clients"
	, tag: "repaired-npm-clients"
	, workflow: "candidate-repaired-npm-clients.yml"
	, title: "Reinstall six repaired npm releases across five hosts"
	, setup: ["Check out the named-install verifier","Check out the exact downstream fixtures","Install the pinned downstream tools"]
	, execution: "Verify original packages and run the relocated named clients"
	, uploadStep: "Retain the named-client results"
	, requireSuccess: true
	, maxMiB: 4
};
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const orig=singleSuccessorUpload(producer),delivery=singleSuccessorUpload(child);
const parentRaw=await readFile(parentPath),parent=JSON.parse(parentRaw),h=parent.hosted;
assert.equal(sha256(parentRaw),"198317ec5df2218aefc90cca0adad4ff407be4a93b54c4f07eb538c2d8b22438","Wrong independently verified parent receipt");
assert.equal(parentRaw.toString(),canonicalJson(parent));
assert.deepEqual([h.runId,h.job.id,h.runAttempt,h.artifact.id,h.artifact.bytes,h.artifact.apiDigest,h.log],
	[producer.run,producer.job,1,orig.a.id,orig.a.size_in_bytes,orig.a.digest,sha256(orig.log)]);
const namedRaw=await withBoundedCandidateArchive(delivery.a,null,child.maxMiB,async root=>{
	assert.deepEqual(await readdir(root),["named.json"]);return readFile(join(root,"named.json"));
});
const named=JSON.parse(namedRaw);assert.equal(namedRaw.toString(),canonicalJson(named));
const once=line=>assert.equal(delivery.events.filter(e=>e===line).length,1,line);
once("Repaired npm corpus client report "+sha256(namedRaw));
for(const {suite,route,calls} of named.rows)once(suite+" "+route+" named clients "+sha256(canonicalJson(calls)));
const lock=JSON.parse(git("show",product+":package-lock.json")),facts={},local={};
await withBoundedCandidateArchive(orig.a,null,producer.maxMiB,async root=>{
	const source=parent.documents["npm-direct-corpus"];
	assert.equal(await readFile(join(root,"comparison.json"),"utf8"),canonicalJson({candidate: product,verifier: producer.verifier,results: source.results,failures: []}));
	for(const suite of Object.keys(corpusPackages))
	{
		const caller=npmCorpusClients[suite].files.map(p=>git("show",product+":tests/fixtures/"+p).toString()).join("\n");
		for(const pass of ["first","second"])
		{
			const dir=join(root,suite,pass);assert.deepEqual(await checkCorpusBuild(dir,suite),source.results[suite]);
			assert.deepEqual(JSON.parse(await readFile(join(dir,"npm/report.json"))),parent.documents["npm-report-"+suite]);
		}
		for(const route of ["ordinary-source","reviewed-ir"])
		{
			const key=suite+"/"+route,handoff=join(root,suite,"first/npm",route);
			facts[key]=await npmContractArchive(handoff,suite,caller,route);
			const [row]=named.rows.filter(r=>r.suite===suite&&r.route===route);assert.ok(row);assert.equal(row.calls.original,sha256(caller));
			const scratch=await mkdtemp(join(tmpdir(),"lb-independent-npm-"));
			try
			{
				const calls=await runDependentConsumers({handoff,scratch,load,lock,route,facts: facts[key],nodeOnly: true,contractSuite: suite,contractCaller: caller});
				assert.deepEqual([calls.original,calls.source],[row.calls.original,row.calls.source]);local[key]={};
				for(const [profile,v] of Object.entries(calls.profiles))
				{
					const {node,...localResult}=v,{node: hostedNode,...hostedResult}=row.calls.profiles[profile];
					assert.match(node,/^v22\.\d+\.\d+$/u);assert.match(hostedNode,/^v22\.\d+\.\d+$/u);assert.deepEqual(localResult,hostedResult);
					local[key][profile]={node,hostedNode,comparison: sha256(canonicalJson(localResult))};
				}
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
	}
});
const positions=repairedNpmClientPositions(parent,named,facts);clean();
const hosted={run: child.run,job: child.job,attempt: 1,upload: delivery.a.id,digest: delivery.a.digest,bytes: delivery.a.size_in_bytes,log: sha256(delivery.log)};
await writeFile(resolve(out),canonicalJson({scope: "replayed-repaired-npm-named-consumers",product,verifier,hosted,parent: sha256(parentRaw),namedSha256: sha256(namedRaw),named,facts,local,positions}),{flag: "wx"});
console.log("Verified six component-only npm releases in five host profiles:",positions.length,"unique installed positions.");

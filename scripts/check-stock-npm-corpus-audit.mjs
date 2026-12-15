/** @file Reopen both builds for all historical and repaired five-host installations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkCorpusBuild,corpusPackages,npmCorpusClients} from "./lib/candidate-npm-corpus.mjs";
import {npmContractArchive} from "./lib/candidate-npm-contracts.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {stockNpmAuditUpload} from "./lib/stock-npm-audit-upload.mjs";
import {checkStockCorpusClients,stockCorpusParent} from "./lib/stock-npm-corpus-audit.mjs";

const [mode,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length);
const origin=await stockCorpusParent(mode),{parent,lane}=origin,product=lane.artifactProduct;
const verifier="fb5b0e3f30ea8d7ba086f0b0b5aa60668875baea",runId=49460272085;
const {hosted,events,a}=stockNpmAuditUpload({
	runId,verifier,tag: "corpus"
	, title: "Reinstall six "+mode+" npm releases across five hosts"
	, steps: [
		"Check out the named-install verifier"
		, "Check out the exact downstream fixtures"
		, "Install the pinned downstream tools"
		, "Verify original packages and run the relocated named clients"
		, "Retain the named-client results"
	]
	, name: "candidate-npm-corpus-clients-"+product+"-"+verifier
});
const bytes=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await readdir(root),["named.json"]);
	return readFile(join(root,"named.json"));
});
const named=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(named));
const prefix=mode==="historical"?"Historical npm corpus control ":"Repaired npm corpus client report ";
const lines=named.rows.map(({suite,route,calls})=>suite+" "+route+" named clients "+sha256(canonicalJson(calls)));
assert.deepEqual(events.filter(e=>e.includes(" named clients ")||e.startsWith(prefix)),[...lines,prefix+sha256(bytes)]);

const original=singleSuccessorUpload(lane),h=parent.hosted,facts={};
assert.deepEqual([h.artifact.id,h.artifact.bytes,h.artifact.apiDigest,h.log],[original.a.id,original.a.size_in_bytes,original.a.digest,sha256(original.log)]);
await withBoundedCandidateArchive(original.a,null,lane.maxMiB,async root=>{
	const {results}=parent.documents["npm-direct-corpus"];
	assert.equal(await readFile(join(root,"comparison.json"),"utf8"),canonicalJson({candidate: product,verifier: lane.verifier,results,failures: []}));
	for(const suite of Object.keys(corpusPackages))
	{
		const caller=npmCorpusClients[suite].files.map(p=>execFileSync("git",["show",product+":tests/fixtures/"+p],{encoding: "utf8"})).join("\n");
		for(const pass of ["first","second"])
		{
			const dir=join(root,suite,pass);
			assert.deepEqual(await checkCorpusBuild(dir,suite),results[suite]);
			assert.deepEqual(JSON.parse(await readFile(join(dir,"npm/report.json"))),parent.documents["npm-report-"+suite]);
			for(const route of ["ordinary-source","reviewed-ir"])
			{
				const key=suite+"/"+route,inventory=await npmContractArchive(join(dir,"npm",route),suite,caller,route);
				if(pass==="first")facts[key]=inventory;
				else assert.deepEqual(inventory,facts[key]);
			}
		}
	}
});
checkStockCorpusClients(origin,named,facts);
const receipt=canonicalJson({scope: "hosted-stock-npm-corpus-process-audit",mode,parent: origin.digest,hosted,named});
await writeFile(out,receipt,{flag: "wx"});
console.log(mode,"verified both original builds and six installations",sha256(receipt));

/** @file Install each distinct original corpus release by name in real downstream applications. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkCorpusBuild,corpusPackages,npmCorpusClients} from "./lib/candidate-npm-corpus.mjs";
import {npmContractArchive} from "./lib/candidate-npm-contracts.mjs";
import {runDependentConsumers} from "./lib/candidate-dependent-install.mjs";
import {checkFieldResolution} from "./lib/successor-npm-field-positions.mjs";
import {repairedNpmLane,successorNpmLane} from "./lib/successor-npm-corpus.mjs";
import {relocatedNpmCorpusBrowsers} from "./lib/repaired-npm-corpus-browser.mjs";
import {checkNamedCorpusRow} from "./lib/repaired-npm-client-observations.mjs";

const args=process.argv.slice(2),audit=args[0]==="--audit-control";
if(audit)args.shift();
const [checkout,dest,filter,...extra]=args;assert.ok(checkout&&dest&&!extra.length);
if(audit)assert.ok(!filter&&(dest==="--preflight"||!dest.startsWith("--")));
const control=audit||dest==="--node-control"||dest==="--browser-control",preflight=dest==="--preflight",lane=control?successorNpmLane:repairedNpmLane;
if(filter)assert.ok(control&&Object.hasOwn(corpusPackages,filter));
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),product=lane.artifactProduct;
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const blob=p=>git("show",product+":"+p),load=p=>import(pathToFileURL(join(cwd,p))),lock=JSON.parse(blob("package-lock.json"));
const clients={};
for(const [suite,c] of Object.entries(npmCorpusClients))
{
	const caller=c.files.map(f=>blob("tests/fixtures/"+f).toString()).join("\n");
	assert.ok(caller.includes("export const "+c.check+" = api =>"));clients[suite]=caller;
}
if(preflight)
{console.log("Authenticated downstream callers:",Object.fromEntries(Object.entries(clients).map(([k,c])=>[k,sha256(c)])));process.exit(0);}
const {a,log}=singleSuccessorUpload(lane),rows=[];
let historical;
if(audit||dest==="--browser-control")
{
	const path="docs/evidence/successor-c601940/npm-corpus-hosted.json";
	const bytes=await readFile(new URL("../"+path,import.meta.url)).catch(err=>{
		if(err.code!=="ENOENT")throw err;
		return execFileSync("git",["show","HEAD:"+path],{cwd: new URL("../",import.meta.url),maxBuffer: 1<<20});
	});
	assert.equal(sha256(bytes),"8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc");
	historical=JSON.parse(bytes);
}
await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const comparison=JSON.parse(await readFile(join(root,"comparison.json")));
	assert.deepEqual([comparison.candidate,comparison.verifier,comparison.failures,Object.keys(comparison.results).sort()],[product,lane.verifier,[],Object.keys(corpusPackages).sort()]);
	for(const [suite,[pkg]] of Object.entries(corpusPackages))
	{
		if(filter&&filter!==suite)continue;
		const first=await checkCorpusBuild(join(root,suite,"first"),suite);assert.deepEqual(await checkCorpusBuild(join(root,suite,"second"),suite),first);assert.deepEqual(first,comparison.results[suite]);
		const caller=clients[suite],reports=await Promise.all(["first","second"].map(pass=>readFile(join(root,suite,pass,"npm/report.json"))));assert.deepEqual(...reports);
		for(const row of first)
		{
			const route=row.path,handoff=join(root,suite,"first/npm",route);
			assert.deepEqual([row.consumerSha256,row.result],[sha256(caller),npmCorpusClients[suite].outcome]);
			const facts=await npmContractArchive(handoff,suite,caller,route);assert.deepEqual([facts.component,facts.runtime,facts.receipt],[row.component,row.runtime,row.receipt]);
			const scratch=await mkdtemp(join(tmpdir(),"lb-npm-corpus-client-"));
			try
			{
				const calls=await runDependentConsumers({handoff,scratch,load,lock,route,facts,nodeOnly: true,contractSuite: suite,contractCaller: caller});
				assert.equal(calls.original,row.consumerSha256);
				for(const [profile,p] of Object.entries(calls.profiles))
					checkFieldResolution(pkg,p.resolved,facts,profile==="browser-react"?p.browser.framework:[]);
				if(dest!=="--node-control")calls.browsers=await relocatedNpmCorpusBrowsers({cwd,scratch,handoff,suite,caller,load,lock,facts});
				const result={suite,route,facts,calls};if(historical)checkNamedCorpusRow(historical,result,facts);
				rows.push(result);console.log(suite,route,"named clients",sha256(canonicalJson(calls)));
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
	}
});
clean();if(!control||audit)
{
	assert.equal(rows.length,6);
	const receipt=canonicalJson({
		schemaVersion: 1
		, scope: audit?"historical-stock-npm-corpus-controls":"named-repaired-npm-corpus-clients"
		, product
		, producer: lane.verifier
		, hosted: {run: lane.run,job: lane.job,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,log: sha256(log)}
		, rows
	});
	await writeFile(resolve(dest),receipt,{flag: "wx"});console.log(audit?"Historical npm corpus control":"Repaired npm corpus client report",sha256(receipt));
}

/** @file Build and deploy two independent, relocated copies of the frozen standalone Zend record fixture. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,target,...extra]=process.argv.slice(2);assert.ok(checkout && target && !extra.length);
const candidate=await realpath(checkout),dest=resolve(target),run=promisify(execFile);
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),corpusCandidate);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
process.chdir(candidate);
const load=p=>import(pathToFileURL(join(candidate,p)));
const {prepareZendAuthorProject}=await load("tests/helpers/php-wasm-zend-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const history="docs/evidence/php-wasm-host-record-20261126/reviewed.json";
const past=JSON.parse(await git("show",corpusCandidate+":"+history));
const archived=past.packages.find(p=>p.route==="reviewed");
assert.equal(archived.packages.find(p=>p.role==="component").sha256,"eb128694cbefa7f96ae4bc6f8b9cf383c977293fc5e17dc6c1e0a59eb3407ec9");
const fixture=new URL("../tests/fixtures/candidate-zend-gauge/workshop.binding-ir.json",import.meta.url);
const review=sha256(await readFile(fixture));
assert.equal(review,"e7771be351d4f09f81484714736e95e2c8c1f62b0dd41afb8f6c5e69b1bb82bb");
const prepare=async(root,route)=>{
	const {project,configPath,cfg}=await prepareZendAuthorProject(root,route==="peer"?"sidekick":"workshop",true,true,route!=="peer");
	if(route==="reviewed")
	{delete cfg.exports;await writeFile(configPath,canonicalJson(cfg));await copyFile(fixture,join(project,"workshop.binding-ir.json"));}
	const {sourceTreeSha256}=await inspectLeanProject(project);
	return {project,tree: sourceTreeSha256};
};
const routes=["peer","ordinary","reviewed"],preflight=target==="--preflight",trials={};
if(!preflight)await mkdir(dest);
for(const round of preflight?["preflight"]:["first","second"])
{
	const root=await mkdtemp(join(tmpdir(),"zend-gauge-author-"));
	try
	{
		const out=join(dest,round),rows={};
		if(!preflight) await mkdir(out);
		for(const route of routes)
		{
			const stage=join(root,route);await mkdir(stage);
			const {project,tree}=await prepare(stage,route);assert.match(tree,/^[a-f0-9]{64}$/u);
			if(preflight)
			{rows[route]=tree;continue;}
			const release=join(stage,"release"),evidence=join(out,route);
			try
			{await run(process.execPath,[join(candidate,"scripts/lean-bridge.mjs"),"build","--project",project,"--target","php-wasm","--output",release,"--json","--progress","none"],{cwd: candidate,timeout: 900000});}
			catch(error)
			{throw new Error([error.message,error.stdout,error.stderr].join("\n"),{cause: error});}
			await retainPackageSetEvidence(release,evidence);
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(evidence,"package-set-receipt.json")});
			assert.equal(receipt.source.treeSha256,tree);
			rows[route]={tree,receipt: result.receiptSha256,archives: receipt.packages.map(p=>({role: p.role,sha256: p.artifacts[0].sha256}))};
		}
		assert.notDeepEqual(rows.ordinary,rows.reviewed);
		if(preflight)
		{console.log("Verified author inputs",JSON.stringify(rows));continue;}
		trials[round]=rows;
		for(const route of ["ordinary","reviewed"])
		{
			const caller=fileURLToPath(new URL("run-candidate-zend-gauge.mjs",import.meta.url));
			const report=join(out,route+"-client.json");
			await run(process.execPath,[caller,candidate,join(out,route),join(out,"peer"),route,process.env.LEAN_BRIDGE_PHP_WASM_HOST,report],{timeout: 600000});
			const result=JSON.parse(await readFile(report));assert.equal(result.receipts.primary,rows[route].receipt);assert.equal(result.receipts.peer,rows.peer.receipt);
			rows[route].installed=sha256(await readFile(report));
		}
	}finally
	{await rm(root,{recursive: true,force: true});}
}
if(!preflight)
{
	assert.deepEqual(trials.second,trials.first);
	assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
	await writeFile(join(dest,"comparison.json"),canonicalJson({candidate: corpusCandidate,profile: "php-wasm-zend-host-io-v1",historicalReview: {receipt: archived.receipt,sha256: review},trials}),{flag: "wx"});
	console.log("Two independent author roots, six reproducible handoffs, sixteen relocated executions.");
}

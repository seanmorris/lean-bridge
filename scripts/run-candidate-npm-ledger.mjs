/** @file Build Ledger twice from each independent author input; exercise only its installed releases. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkLedgerHosts,ledgerArchive} from "./lib/candidate-ledger-contract.mjs";
import {runLedgerConsumers} from "./lib/candidate-ledger-consumers.mjs";
import {prepareLedgerAuthor} from "./lib/candidate-npm-ledger-author.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout && dest && !extra.length);
const cwd=await realpath(checkout),out=resolve(dest),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const inputs={};
for(const path of ["tests/fixtures/php-wasm-sync-io/Ledger.lean","tests/fixtures/ruby-sync-io/RubyIO.lean","tests/helpers/javascript-wasm-io-calls.mjs","tests/fixtures/javascript-ledger/consumer.mts","tests/fixtures/javascript-ledger/react.mjs","tests/fixtures/javascript-ledger/worker.mjs"])
{
	const raw=git("show",candidate+":"+path);assert.deepEqual(raw,await readFile(join(cwd,path)));inputs[path]=sha256(raw);
}
if(dest==="--preflight")
{
	const work=await mkdtemp(join(tmpdir(),"lb-ledger-inputs-"));
	try
	{for(const route of ["ordinary","reviewed"]) await prepareLedgerAuthor(cwd,join(work,route),route,inspectLeanProject);}
	finally
	{await rm(work,{recursive: true});}
	console.log("Verified both Ledger author trees and original public callers");process.exit(0);
}
const cli=join(cwd,"scripts/lean-bridge.mjs");await mkdir(out);const routes={};
for(const route of ["ordinary","reviewed"])
{
	const dir=join(out,route);await mkdir(dir);const builds=[];
	for(const pass of ["first","second"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-ledger-author-")),project=join(scratch,"author"),release=join(scratch,"release");
		try
		{
			console.log(route+" "+pass+": compile Ledger");await prepareLedgerAuthor(cwd,project,route,inspectLeanProject);
			try
			{execFileSync(process.execPath,[cli,"build","--project",project,"--target","npm","--output",release,"--json","--progress","none"],{cwd,timeout: 480000,env: {...process.env,LEAN_BRIDGE_BUILD_BACKEND: "auto"}});}
			catch(error)
			{console.error(String(error.stdout??"").slice(-4000));throw error;}
			const handoff=join(dir,pass);await retainPackageSetEvidence(join(release,"packages/npm"),handoff);
			builds.push(await ledgerArchive(handoff,route));
		}
		finally
		{await rm(scratch,{recursive: true});}
		await assert.rejects(stat(scratch),{code: "ENOENT"});
	}
	assert.deepEqual(builds[0],builds[1]);const work=await mkdtemp(join(tmpdir(),"lb-ledger-clients-"));
	try
	{
		console.log(route+": source-free installed clients");
		const consumers=await runLedgerConsumers({cwd,work,set: join(dir,"first"),facts: builds[0]});
		checkLedgerHosts(consumers,builds[0],inputs);
		await writeFile(join(dir,"consumers.json"),canonicalJson(consumers),{flag: "wx"});routes[route]={builds,consumers};
	}
	finally
	{await rm(work,{recursive: true});}
	clean();
}
const a=routes.ordinary.builds[0],b=routes.reviewed.builds[0];
assert.notEqual(a.component.sha256,b.component.sha256);assert.notEqual(a.receipt,b.receipt);assert.deepEqual(a.runtime,b.runtime);
const raw=canonicalJson({candidate,verifier,inputs,routes});await writeFile(join(out,"comparison.json"),raw,{flag: "wx"});console.log("verified Ledger comparison: "+sha256(raw));

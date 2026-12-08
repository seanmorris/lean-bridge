/** @file Collect candidate-native oracle evidence across independent installed host projections. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename,join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { observeOracleBuilds,oracleLibraries,oracleProfiles,oracleRoutes,retainOracleBuild } from "./lib/candidate-oracle-handoff.mjs";

const [checkout,destination,...extra] = process.argv.slice(2);
assert.ok(checkout && destination && !extra.length);
const candidate=await realpath(checkout); assert.equal(process.cwd(),candidate);
const git=(...args)=>execFileSync("git",args,{cwd: candidate,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const fromCandidate=path=>import(pathToFileURL(join(candidate,path)).href);
// Collect executions, not inventory credit. The candidate's global hostTarget snapshot
// is stale. The independent join must still validate the cases and required positions.
const inventoryBlob=git("rev-parse","HEAD:docs/type-surface.v1.json");
assert.equal(inventoryBlob,"9d53f1ca9575d4c2b518f2d8ed9e8762df976538");
const {corpusProfiles,validateCorpusObservation}=await fromCandidate("tests/helpers/type-corpus.mjs");
const {corpusLibraries,corpusCases,corpusHostCase,corpusSignatures}=await fromCandidate("tests/fixtures/type-corpus/cases.mjs");
assert.deepEqual(corpusLibraries.map(l=>l.id),oracleLibraries);
const helper="tests/helpers/type-corpus-native.mjs";
for(const l of corpusLibraries)
{
	assert.equal(corpusSignatures(l).length,l.operations.length);
	for(const p of oracleProfiles) assert.ok(corpusCases(l).every(c=>corpusHostCase(c,p).id===c.id));
}
if(destination==="--preflight")
{
	assert.equal(typeof (await fromCandidate(helper)).runNativeCorpusLibrary,"function");
	console.log("Verified candidate checkout, inventory identity and executable corpus inputs; no build or cell credit.");
	process.exit(0);
}
const verifier=process.env.GITHUB_SHA; assert.match(verifier,/^[0-9a-f]{40}$/u);
const output=resolve(destination); await mkdir(output);
const json=(file,value)=>writeFile(file,canonicalJson(value),{flag: "wx"});
let active;
const stop=observeOracleBuilds(candidate,async(built,opts)=>{
	assert.ok(active); const pass=basename(built.output);
	assert.equal(pass,"release-"+active.copies.length); // negative probes must throw, not become positive builds
	active.copies.push(await retainOracleBuild(built,opts.projectRoot,output,active.library,active.route));
});
const results=[],failures=[];
try
{
	const {runNativeCorpusLibrary}=await fromCandidate(helper);
	for(const l of corpusLibraries) for(const route of oracleRoutes)
	{
		active={library: l.id,route,copies: []}; const cleanups=[], dir=join(output,l.id,route);
		try
		{
			await mkdir(dir,{recursive: true});
			const runs=await runNativeCorpusLibrary({after: fn=>cleanups.push(fn),diagnostic: msg=>console.log(l.id,route,msg)},l,oracleProfiles,{path: route});
			assert.equal(active.copies.length,2); assert.deepEqual(active.copies[0],active.copies[1]);
			assert.deepEqual(runs.map(r=>r.profile),oracleProfiles);
			const base=active.copies[0], oracle=runs[0].oracle;
			for(const r of runs)
			{
				assert.equal(r.receiptSha256,base.receipt); assert.equal(r.declarationEvidence.modelSha256,base.model);
				assert.equal(r.bindingIrSha256,base.bindingIr); assert.deepEqual(r.oracle,oracle);
				assert.equal(r.oracleEvidence.resultSha256,sha256(canonicalJson(oracle)));
			}
			// Keep the candidate's unaltered observations even if the additional interpreter fails.
			await json(join(dir,"runs.json"),runs);
			const primary=runs.find(r=>r.profile==="python"); assert.match(primary.observation.hostVersion,/^3\.11\./u);
			const cases=corpusCases(l);
			const request={
				module: l.pythonModule
				, operations: Object.fromEntries(l.operations.map((op,i)=>[op,l.snakeOperations[i]]))
				, cases: cases.map(c=>corpusHostCase(c,"python"))
				, oracle
				, errors: corpusProfiles.python.errors
				, signatures: Object.fromEntries(corpusSignatures(l).map(s=>[s.name.slice(l.module.length+1),s]))
				, recordFields: l.recordFields
			};
			const scratch=await mkdtemp(join(tmpdir(),"lb-candidate-oracle-wheel-")); cleanups.push(()=>rm(scratch,{recursive: true,force: true}));
			const env={PATH: "/unavailable",HOME: scratch,PYTHONNOUSERSITE: "1",CC: "/unavailable/cc",CXX: "/unavailable/cxx",LEAN_BRIDGE_LEAN_PREFIX: "/unavailable/lean",LEAN_BRIDGE_NATIVE_ROOT: "/unavailable/runtime"};
			const run=(python,args)=>execFileSync(python,args,{cwd: scratch,env,encoding: "utf8",maxBuffer: 8<<20,timeout: 120000});
			const wheel=basename(primary.archive.path); assert.match(wheel,/\.whl$/u);
			await copyFile(join(output,"blobs",primary.archiveSha256),join(scratch,wheel));
			const interpreter=await realpath(process.env.LEAN_BRIDGE_CORPUS_SECOND_PYTHON);
			run(interpreter,["-I","-m","venv",join(scratch,"env")]);
			const python=join(scratch,"env/bin/python"), source=await readFile(join(candidate,"tests/fixtures/type-corpus/consumers/python.py"));
			await writeFile(join(scratch,"consumer.py"),source,{flag: "wx"}); await json(join(scratch,"request.json"),request);
			run(python,["-I","-m","pip","--isolated","install","--no-index","--no-deps","--no-cache-dir",wheel]);
			const secondary=JSON.parse(run(python,["-I","consumer.py","request.json"]));
			assert.match(secondary.hostVersion,/^3\.12\./u); validateCorpusObservation(l,cases,oracle,secondary);
			assert.deepEqual(secondary.results,primary.observation.results);
			await json(join(dir,"python312.json"),{source: sha256(source),request: sha256(canonicalJson(request)),archive: primary.archiveSha256,observation: secondary});
			results.push({library: l.id,route,copies: active.copies,runs: sha256(canonicalJson(runs))});
			console.log(l.id,route,"completed all four installed callers and both Python versions");
		}
		catch(error)
		{
			console.error(l.id,route,error.stack,error.details??"",error.stdout??""); failures.push({library: l.id,route,error: error.message});
		}
		finally
		{ for(const cleanup of cleanups.reverse()) await cleanup(); active=null; }
	}
}
finally
{ stop(); }
assert.equal(git("status","--porcelain","--untracked-files=no"),"");
await json(join(output,"comparison.json"),{schemaVersion: 1,candidate: corpusCandidate,verifier,inventoryBlob,helper: sha256(await readFile(join(candidate,helper))),results,failures});
if(failures.length) throw Error(JSON.stringify(failures));

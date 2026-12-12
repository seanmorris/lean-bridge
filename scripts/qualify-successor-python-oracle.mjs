/** @file Run the missing CPython interpreter against the four previously built successor wheels. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCases,corpusHostCase,corpusLibraries,corpusSignatures} from "../tests/fixtures/type-corpus/cases.mjs";
import {corpusProfiles,validateCorpusObservation} from "../tests/helpers/type-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {scriptedReceiptPins} from "./lib/successor-scripted-oracle-claims.mjs";
import {pythonOracleClaims} from "./lib/successor-python-oracle.mjs";

const [interpreter,dest,...extra]=process.argv.slice(2);
if(interpreter==="--check-inputs"&&!dest)
{
	const caller=sha256(await readFile(new URL("../tests/fixtures/type-corpus/consumers/python.py",import.meta.url)));
	for(const [key,pin] of Object.entries(scriptedReceiptPins))
	{
		const raw=await readFile(new URL("../docs/evidence/successor-c601940/scripted-oracle/"+key+"-hosted.json",import.meta.url));assert.equal(sha256(raw),pin);
		const r=JSON.parse(raw);assert.equal(r.installs.python.caller,caller);assert.ok(corpusCases(corpusLibraries.find(l=>l.id===r.library)).length);
	}
	console.log("All four pinned wheel inputs and their caller are present.");process.exit(0);
}
assert.ok(interpreter&&dest&&!extra.length);
const tool=await realpath(interpreter),out=resolve(dest),results={};
const version=execFileSync(tool,["-I","-c","import platform; print(platform.python_implementation(),platform.python_version())"],{encoding: "utf8"}).trim();
assert.equal(version,"CPython 3.12.16");
const verifier=execFileSync("git",["rev-parse","HEAD"],{encoding: "utf8"}).trim();
const product="c601940973e36c37c08b118f29538180f435b2ae",source=await readFile(new URL("../tests/fixtures/type-corpus/consumers/python.py",import.meta.url));
for(const l of corpusLibraries)for(const route of ["ordinary-source","reviewed-ir"])
{
	const key=l.id+"-"+route,raw=await readFile(new URL("../docs/evidence/successor-c601940/scripted-oracle/"+key+"-hosted.json",import.meta.url));
	assert.equal(sha256(raw),scriptedReceiptPins[key]);const r=JSON.parse(raw),p=r.installs.python,h=r.hosted;
	assert.deepEqual([r.product,r.library,r.route,p.version,p.caller,r.python312],[product,l.id,route,"3.11.18",sha256(source),"not-observed"]);
	const a=JSON.parse(corpusApi("artifacts/"+h.upload));
	assert.deepEqual([a.id,a.workflow_run.id,a.digest,a.size_in_bytes,a.expired],[h.upload,h.run,h.digest,h.bytes,false]);
	const cases=corpusCases(l);
	results[key]=await withBoundedCandidateArchive(a,null,260,async root=>{
		const runs=await readFile(join(root,"runs.json"));assert.equal(sha256(runs),r.runs);
		const primary=JSON.parse(runs).find(row=>row.profile==="python");
		assert.equal(sha256(canonicalJson(primary.oracle)),r.oracle);assert.equal(sha256(canonicalJson(primary.observation)),p.observation);
		assert.equal(primary.archiveSha256,p.archive.sha256);
		const request={module: l.pythonModule,operations: Object.fromEntries(l.operations.map((n,i)=>[n,l.snakeOperations[i]])),cases: cases.map(c=>corpusHostCase(c,"python")),oracle: primary.oracle,errors: corpusProfiles.python.errors,signatures: Object.fromEntries(corpusSignatures(l).map(s=>[s.name.slice(l.module.length+1),s])),recordFields: l.recordFields};
		const scratch=await mkdtemp(join(tmpdir(),"lb-python312-oracle-"));
		try
		{
			const app=join(scratch,"application"),original=join(scratch,"venv"),moved=join(scratch,"relocated venv");
			await mkdir(app);const wheel=join(scratch,basename(p.archive.path));
			assert.match(basename(wheel),/^[a-z_]+-1\.0\.0-py3-none-manylinux_2_38_x86_64\.whl$/u);
			await copyFile(join(root,"blobs",p.archive.sha256),wheel);assert.equal(await archiveDigest(wheel),p.archive.sha256);
			const env={PATH: "/no-publisher-tools",PYTHONNOUSERSITE: "1",CC: "/no-compiler",CXX: "/no-compiler",LEAN_BRIDGE_LEAN_PREFIX: "/no-lean",LEAN_BRIDGE_NATIVE_ROOT: "/no-runtime"};
			const run=(python,args)=>execFileSync(python,["-I",...args],{cwd: app,env,encoding: "utf8",timeout: 120000,maxBuffer: 8<<20});
			run(tool,["-m","venv",original]);run(join(original,"bin/python"),["-m","pip","--isolated","install","--no-index","--only-binary=:all:","--no-cache-dir",wheel]);
			await unlink(wheel);await writeFile(join(app,"consumer.py"),source,{flag: "wx"});
			await writeFile(join(app,"request.json"),canonicalJson(request),{flag: "wx"});
			const exercise=dir=>{
				const python=join(dir,"bin/python");
				const locations=JSON.parse(run(python,["-c","import importlib,sys,json; print(json.dumps([sys.prefix,importlib.import_module(sys.argv[1]).__file__]))",l.pythonModule]));
				assert.equal(locations[0],dir);assert.ok(locations[1].startsWith(dir+"/lib/python3.12/site-packages/"));
				const observed=JSON.parse(run(python,["consumer.py","request.json"]));assert.equal(observed.hostVersion,"3.12.16");
				validateCorpusObservation(l,cases,primary.oracle,observed);assert.deepEqual({...observed,hostVersion: "3.11.18"},primary.observation);
				return {module: locations[1].slice(dir.length+1),observation: sha256(canonicalJson(observed)),observed};
			};
			const first=exercise(original);await rename(original,moved);const second=exercise(moved);assert.deepEqual(first,second);
			const {observed,...installed}=first;console.log(key+": "+observed.results.length+" results before and after relocation");
			return {archive: p.archive.sha256,upload: h.upload,primary: scriptedReceiptPins[key],oracle: r.oracle,caller: p.caller,request: sha256(canonicalJson(request)),installed,relocated: second.observation,observed};
		}
		finally
		{await rm(scratch,{recursive: true,force: true});}
	});
}
const report={scope: "installed-successor-python312-oracle",product,verifier,version,results};
await writeFile(out,canonicalJson({...report,positions: await pythonOracleClaims(report)}),{flag: "wx"});

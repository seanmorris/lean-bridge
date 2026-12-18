/** @file Run the original Shop or Telemetry application against a relocated, offline, named wheel or gem. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {verifyNativeFiles} from "../src/build/native-artifacts.mjs";
import {corpusCases,corpusHostCase,corpusLibraries,corpusSignatures} from "../tests/fixtures/type-corpus/cases.mjs";
import {corpusProfiles,validateCorpusObservation} from "../tests/helpers/type-corpus.mjs";
import {installPythonWheel} from "../tests/helpers/python-wheel-install.mjs";
import {installFinContainerEdgeRuby,runFinContainerEdgeRuby} from "../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {installNamedReleaseGem} from "./lib/successor-scripting-null-install.mjs";

const [root,key,profile,version,cmd,gem,...extra]=process.argv.slice(2),python=profile==="python";
assert.ok(!extra.length&&(python?!gem&&["3.11.18","3.12.16"].includes(version):profile==="ruby"&&gem&&version==="3.3.12"));
const l=corpusLibraries.find(x=>x.id===key);assert.ok(l);const name=key+"-corpus",cases=corpusCases(l),module=l[profile+"Module"];
const env={PATH: "/no-publisher-tools",CC: "/no-compiler",CXX: "/no-compiler",PYTHONNOUSERSITE: "1",LEAN_BRIDGE_LEAN_PREFIX: "/no-lean"};
const tool=execFileSync(cmd,["--version"],{encoding: "utf8",env}).trim();
if(python)assert.equal(tool,"Python "+version);else assert.ok(tool.startsWith("ruby "+version+" "));
const rows=JSON.parse(await readFile(join(root,"runs.json"))).filter(r=>r.profile===profile);assert.equal(rows.length,1);
const [primary]=rows,{oracle,observation}=primary,archive=primary.archive;assert.deepEqual([archive.name,archive.version,archive.sha256],[name,"1.0.0",primary.archiveSha256]);
const request={
	module
	, operations: Object.fromEntries(l.operations.map((n,i)=>[n,l.snakeOperations[i]]))
	, cases: cases.map(c=>corpusHostCase(c,profile))
	, oracle,errors: corpusProfiles[profile].errors
	, signatures: Object.fromEntries(corpusSignatures(l).map(s=>[s.name.slice(l.module.length+1),s]))
	, recordFields: l.recordFields
	, ...python?{}:{require: l.rubyRequire,distribution: name,version: "1.0.0"}
};
const ext=python?"py":"rb",source=await readFile(new URL("../tests/fixtures/type-corpus/consumers/"+profile+"."+ext,import.meta.url));
const hash=v=>sha256(canonicalJson(v)),scratch=await mkdtemp(join(tmpdir(),"lb-scripted-oracle-"));let result;
try
{
	const app=join(scratch,"application"),initial=join(scratch,"initial"),moved=join(scratch,"moved installation"),feed=join(scratch,"feed");
	for(const path of [app,initial,feed])await mkdir(path);
	const file=join(feed,basename(archive.path));await copyFile(join(root,"blobs",archive.sha256),file);assert.equal(sha256(await readFile(file)),archive.sha256);
	await writeFile(join(app,"consumer."+ext),source,{flag: "wx"});await writeFile(join(app,"request.json"),canonicalJson(request),{flag: "wx"});
	const receive=python?await installPythonWheel({root: initial,archive: file,python: cmd,requestName: name})
		:await installFinContainerEdgeRuby({command: cmd,gemCommand: gem,root: initial,archive: file,archiveSha256: archive.sha256,installByName: installNamedReleaseGem.bind(null,name)});
	await rm(feed,{recursive: true});const stages=[];
	for(const relocated of [false,true])
	{
		if(relocated)await rename(initial,moved);const dir=relocated?moved:initial;let output,inner;
		if(python)
		{
			const run=(...args)=>runCleanStockApplication(join(dir,"venv/bin/python"),["-I","-B",...args],{cwd: app,env,encoding: "utf8",timeout: 120000});
			const prefix=join(dir,"venv"),site=join(prefix,"lib/python"+version.split(".").slice(0,2).join(".")+"/site-packages");
			assert.deepEqual(JSON.parse(run("-c","import importlib,sys,json; print(json.dumps([sys.prefix,importlib.import_module(sys.argv[1]).__file__]))",module)),[prefix,join(site,module,"__init__.py")]);
			const raw=await readFile(join(site,module,"lean_bridge/package-receipt.json"));inner=sha256(raw);await verifyNativeFiles(site,JSON.parse(raw).files);
			output=JSON.parse(run("consumer.py","request.json"));
		}
		else
		{
			const ctx={...receive.context,gems: join(dir,"gems")};inner=sha256(ctx.receiptBytes);
			const r=await runFinContainerEdgeRuby(ctx,["consumer.rb","request.json"],app);assert.equal(r.stderr,"");output=JSON.parse(r.stdout);
		}
		assert.deepEqual(output,{...observation,hostVersion: version});validateCorpusObservation(l,cases,oracle,output);
		stages.push({relocated,inner,observation: hash(output)});
	}
	result={profile,version,tool,interpreter: sha256(await readFile(cmd)),module,archive: archive.sha256,oracle: hash(oracle),request: hash(request),caller: sha256(source),resolution: receive.resolution,...python?{requires: receive.requires}:{},stages};
}
finally
{await rm(scratch,{recursive: true});}
process.stdout.write(canonicalJson(result));

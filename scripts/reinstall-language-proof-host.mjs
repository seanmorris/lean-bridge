/** Guest application: use only an exact prepared feed and the original public/forbidden programs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installFinContainerEdgePython,runFinContainerEdgePython} from "../tests/helpers/fin-container-edge-python-closure.mjs";
import {installFinContainerEdgeRuby,runFinContainerEdgeRuby} from "../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {installNamedReleaseGem,installNamedReleaseWheel} from "./lib/successor-scripting-null-install.mjs";
const [profile,dir,expectedVersion,tool,gem,...rest]=process.argv.slice(2),py=profile==="python";
assert.ok(rest.length===0&&(py?["3.11.18","3.12.16"].includes(expectedVersion)&&!gem:profile==="ruby"&&expectedVersion==="3.3.12"&&gem));
const c=py?"python":"ruby",ext=py?"py":"rb",prefix=py?"venv":"gems",name="directprooferasure",expected="direct-proof-"+profile+":1005\n";
const command=await realpath(tool),version=execFileSync(command,["--version"],{encoding:"utf8"}).trim();
if(py)assert.equal(version,"Python "+expectedVersion);else assert.ok(version.startsWith("ruby "+expectedVersion+" "));
const report=JSON.parse(await readFile(join(dir,"report.json"))),pkg=report.receipt.packages[0],[a]=pkg.artifacts,archive=join(dir,"handoff",a.path);
assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.requires],[name,"1.0.0",py?"pypi":"rubygems",[]]);
const source=await readFile(join(dir,c,"consumer."+ext)),invalid=await readFile(join(dir,c,"proof-argument-negative."+ext));
assert.equal(sha256(source),report.observation.consumerSha256);const base=await mkdtemp(join(tmpdir(),"lb-proof-consumer-")),stages=[];
try{
	const root=join(base,"installed"),moved=join(base,"moved"),app=join(base,"app");await mkdir(root);await mkdir(app);
	for(const [n,s] of [["consumer",source],["forbidden",invalid]])await writeFile(join(app,n+"."+ext),s,{flag:"wx"});
	const probe=py?"from lean_directprooferasure import keep\nprint(','.join(str(keep(v)) for v in [0, 2147483647, 4294967295]))\n":
		'require "lean_bridge/directprooferasure"\nputs [0, 2147483647, 4294967295].map { |v| LeanBridge::Directprooferasure.keep(v) }.join(",")\n';
	await writeFile(join(app,"bounds."+ext),probe,{flag:"wx"});
	const feed=join(base,"feed"),file=join(feed,basename(archive));await mkdir(feed);await copyFile(archive,file);
	const options={root,archive:file,archiveSha256:a.sha256},installed=py?await installFinContainerEdgePython({...options,baseCommand:command,receiptPath:"lean_directprooferasure/lean_bridge/package-receipt.json",installByName:i=>installNamedReleaseWheel(name,i)}):
		await installFinContainerEdgeRuby({...options,command,gemCommand:gem,installByName:i=>installNamedReleaseGem(name,i)});
	const {context,resolution}=installed;assert.equal(resolution.file,basename(archive));await rm(feed,{recursive:true});
	for(const relocated of [false,true]){
		if(relocated)await rename(root,moved);const ctx={...context,[prefix]:join(relocated?moved:root,prefix)};
		const run=n=>(py?runFinContainerEdgePython:runFinContainerEdgeRuby)(ctx,[n+"."+ext],app);
		const positive=await run("consumer"),bounds=await run("bounds");assert.deepEqual([positive.stdout,positive.stderr,bounds.stdout,bounds.stderr],[expected,"","0,2147483647,4294967295\n",""]);
		let rejected;await assert.rejects(()=>run("forbidden"),e=>{
			assert.equal(e.details?.exitCode,1);assert.ok(e.details.signal==null);
			const match=e.details.stderr.match(py?/takes 1 positional argument but 3 were given/u:/wrong number of arguments \(given 3, expected 1\)/u);
			assert.ok(match,e.details.stderr);rejected={exit:1,diagnostic:match[0]};return true;
		});stages.push({relocated,stdout:positive.stdout,bounds:bounds.stdout,rejected});
	}
	process.stdout.write(canonicalJson({profile,version:expectedVersion,interpreter:sha256(await readFile(command)),archive:a.sha256,caller:sha256(source),negative:sha256(invalid),probe:sha256(probe),
		inner:py?context.receiptSha256:sha256(context.receiptBytes),files:context.expectedSha256,resolution,stages}));
}finally{await rm(base,{recursive:true});}

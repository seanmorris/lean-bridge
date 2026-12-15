/** @file Retain the wheel handoffs that the original Counting test consumes and deletes. Never edit its source. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {immediatePythonEntry,immediatePythonTitle,immediatePythonInputs,runImmediatePythonInstall} from "./lib/candidate-python-immediate.mjs";
import {inspectImmediateWheels} from "./lib/candidate-python-immediate-archive.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);
const cwd=await realpath(checkout),out=resolve(destination),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",corpusCandidate+":"+p);
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const inputs=immediatePythonInputs(get),hash=x=>sha256(canonicalJson(x)),save=(path,x)=>writeFile(path,canonicalJson(x),{flag: "wx"});
for(const [p,pin] of Object.entries(inputs))assert.equal(sha256(await readFile(join(cwd,p))),pin,p);
const url=p=>JSON.stringify(pathToFileURL(join(cwd,p)).href);
/**
 * Prepare a separate downstream application for the original installed client.
 *
 * @param root - Root of the isolated build or deployment.
 * @param handoffs - Release handoffs to stage for the client.
 */
async function stage(root,handoffs)
{
	const build=join(root,"src/build"),helper=join(root,"tests/helpers");await mkdir(build,{recursive: true});await mkdir(helper,{recursive: true});
	for(const d of ["analyze","capsule","release"])await symlink(join(cwd,"src",d),join(root,"src",d));
	const file=join(root,immediatePythonEntry);await writeFile(file,get(immediatePythonEntry),{flag: "wx"});
	const wrapper=join(build,"canonical-build.mjs");
	await writeFile(wrapper,[
		'import assert from "node:assert/strict";import {basename,join} from "node:path";import {copyFile} from "node:fs/promises";'
		, 'import {buildCanonicalProject as build} from '+url("src/build/canonical-build.mjs")+';'
		, 'import {copyPackageSetHandoff} from '+url("tests/helpers/package-set.mjs")+';'
		, 'export async function buildCanonicalProject(opts){const result=await build(opts);const r=basename(opts.outputRoot);assert.ok(["ordinary","reviewed"].includes(r));'
		, 'const dest=join('+JSON.stringify(handoffs)+',r);await copyPackageSetHandoff(opts.outputRoot,dest);'
		, 'for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(opts.outputRoot,f),join(dest,f));return result;}'
	].join("\n"),{flag: "wx"});
	assert.equal(typeof(await import(pathToFileURL(wrapper))).buildCanonicalProject,"function");return file;
}
const scratch=await mkdtemp(join(tmpdir(),"lb-python-immediate-"));
try
{
	if(destination==="--preflight")
	{await stage(join(scratch,"test"),join(scratch,"unused"));console.log("Verified original Counting package, clients and archive observer: "+hash(inputs));}
	else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);const tools={},floors={};await mkdir(out);const control=join(out,"control");await mkdir(control);
		for(const [floor,version] of [["311","3.11.18"],["312","3.12.16"]])
		{
			const py=await realpath(process.env["PY"+floor]);assert.equal(execFileSync(py,["-I","-c","import platform;print(platform.python_version())"],{encoding: "utf8"}).trim(),version);
			tools[floor]={version,binary: sha256(await readFile(py))};const trials=[];floors[floor]=trials;
			for(const pass of ["first","second"])
			{
				const key=floor+"-"+pass,trial=join(out,key),temporary=join(scratch,key);await mkdir(trial);await mkdir(temporary);
				const file=await stage(join(scratch,key+"-test"),trial),env={...process.env,TMPDIR: temporary,LEAN_BRIDGE_CACHE: "off",LEAN_BRIDGE_PYTHON: py,LEAN_BRIDGE_HOST_PYTHON: py};
				for(const k of ["PYTHONPATH","PYTHONHOME","VIRTUAL_ENV","PIP_TARGET","PIP_PREFIX"])delete env[k];
				let tap;console.log("Starting independent CPython cursor build "+key);
				try
				{tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",file],{cwd,env,encoding: "utf8",timeout: 30*60_000,maxBuffer: 4<<20});}catch(e)
				{console.error(String(e.stdout||"").slice(-8000));throw e;}
				checkCorpusTap(tap,immediatePythonTitle);await writeFile(join(control,key+".tap"),tap,{flag: "wx"});
				const facts={},installs={};for(const route of ["ordinary","reviewed"])
				{
					const dir=join(trial,route),{fact,packages}=await inspectImmediateWheels(dir,route,floor);
					assert.ok(tap.includes("# "+route+" receipt "+fact.receipt));facts[route]=fact;installs[route]=await runImmediatePythonInstall(py,version,get,dir,packages,fact.packs);
					console.log(key+"/"+route+" installed, pulled and relocated immediate cursors "+hash(installs[route]));
				}
				assert.notEqual(facts.ordinary.tree,facts.reviewed.tree);assert.notEqual(facts.ordinary.receipt,facts.reviewed.receipt);assert.equal(facts.ordinary.review,facts.reviewed.review);
				trials.push({pass,facts,installs,tap: sha256(tap)});guard();
			}
			assert.deepEqual(trials[0].facts,trials[1].facts);assert.deepEqual(trials[0].installs,trials[1].installs);
		}
		const comparison={schemaVersion: 1,candidate: corpusCandidate,verifier,inputs,tools,floors};await save(join(control,"comparison.json"),comparison);
		console.log("Verified exact CPython immediate iterator packages "+hash(comparison));
	}
}finally
{await rm(scratch,{recursive: true});}

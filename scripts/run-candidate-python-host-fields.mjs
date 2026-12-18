/** @file Run the frozen Rack test, retain its unmodified release wheels, then install only the component by name. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {inspectPythonHostWheels} from "./lib/candidate-python-immediate-archive.mjs";
import {runExactPythonInstall} from "./lib/candidate-python-immediate.mjs";
import {pythonHostFieldInputs,pythonHostFieldEntry,pythonHostFieldTitle,pythonHostFieldOutput,pythonHostWheels,checkPythonHostFieldTrial,pythonHostFieldAuthor} from "./lib/candidate-python-host-fields.mjs";
const [checkout,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length);
const cwd=await realpath(checkout),out=resolve(destination),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",corpusCandidate+":"+p);
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const inputs=pythonHostFieldInputs(get),hash=x=>sha256(canonicalJson(x)),url=f=>JSON.stringify(pathToFileURL(join(cwd,f)).href);
const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
assert.equal(await pythonHostFieldAuthor(get,inspectLeanProject,"ordinary",null),inputs.original.history.cp311.ordinary.tree);
for(const [p,d] of Object.entries(inputs.controls))assert.equal(sha256(await readFile(join(cwd,p))),d,p);
/**
 * Stage a Python host-field trial in the isolated project.
 *
 * @param root - Root of the isolated build or deployment.
 * @param trial - Recorded application trial.
 */
async function stage(root,trial)
{
	const helper=join(root,"tests/helpers");await mkdir(helper,{recursive: true});
	for(const p of ["src","scripts","tests/fixtures","tests/helpers/native-effect-consumers.mjs","tests/helpers/lake-workspace.mjs"])
		await symlink(join(cwd,p),join(root,p));
	const entry=join(root,pythonHostFieldEntry);await writeFile(entry,get(pythonHostFieldEntry),{flag: "wx"});
	const wrapper=join(helper,"package-set.mjs");
	await writeFile(wrapper,[
		'import assert from "node:assert/strict";import {basename,join} from "node:path";import {copyFile} from "node:fs/promises";'
		, 'import {retainPackageSetEvidence as retain,copyPackageSetHandoff} from '+url("tests/helpers/package-set.mjs")+';'
		, 'export async function retainPackageSetEvidence(src,dst){const r=await retain(src,dst),m=/^(ordinary|reviewed)-feed$/.exec(basename(dst));assert.ok(m);'
		, 'const next=join('+JSON.stringify(trial)+',m[1]);await copyPackageSetHandoff(dst,next);'
		, 'for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(src,f),join(next,f));return r;}'
	].join("\n"),{flag: "wx"});assert.equal(typeof(await import(pathToFileURL(wrapper))).retainPackageSetEvidence,"function");return entry;
}
const scratch=await mkdtemp(join(tmpdir(),"lb-python-rack-"));try
{
	if(destination==="--preflight")
	{await stage(join(scratch,"stage"),join(scratch,"unused"));console.log("Verified frozen Rack test, consumers and handoff observer: "+hash(inputs));}
	else
	{
		const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);await mkdir(out);const control=join(out,"control");await mkdir(control);
		const floors={},tools={};
		for(const [floor,version] of [["311","3.11.18"],["312","3.12.16"]])
		{
			const py=await realpath(process.env["PY"+floor]);assert.equal(execFileSync(py,["-I","-c","import platform;print(platform.python_version())"],{encoding: "utf8"}).trim(),version);
			tools[floor]={version,binary: sha256(await readFile(py))};const trials=[];floors[floor]=trials;
			for(const pass of ["first","second"])
			{
				const key=floor+"-"+pass,trial=join(out,key),reports=join(control,key),temp=join(scratch,key);
				await mkdir(trial);await mkdir(reports);await mkdir(temp);
				const entry=await stage(join(scratch,key+"-test"),trial),env={...process.env
					, LEAN_BRIDGE_CACHE: "off",TMPDIR: temp
					, LEAN_BRIDGE_PYTHON_HOST_RECORD_TEST: "1"
					, LEAN_BRIDGE_PYTHON_HOST_RECORD_EVIDENCE: reports
					, LEAN_BRIDGE_PYTHON: py
					, LEAN_BRIDGE_HOST_PYTHON: py};
				for(const k of ["PYTHONPATH","PYTHONHOME","VIRTUAL_ENV","PIP_TARGET","PIP_PREFIX"])delete env[k];
				let tap;try
				{tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap",entry],{cwd,env,encoding: "utf8",timeout: 32*60_000,maxBuffer: 4<<20});}
				catch(e)
				{console.error(String(e.stdout||"").slice(-8000));throw e;}
				checkCorpusTap(tap,pythonHostFieldTitle);await writeFile(join(reports,"run.tap"),tap,{flag: "wx"});const facts={},installs={};
				for(const route of ["ordinary","reviewed"])
				{
					const dir=join(trial,route),{fact,packages}=await inspectPythonHostWheels(dir,route,floor,pythonHostWheels);
					assert.equal(await pythonHostFieldAuthor(get,inspectLeanProject,route,route==="ordinary"?null:await readFile(join(dir,"binding-ir.json"))),fact.tree);
					assert.ok(tap.includes("# "+route+": "+fact.receipt));assert.equal(sha256(await readFile(join(reports,route+".package-set.json"))),fact.receipt);
					const installed=await runExactPythonInstall(py,version,dir,packages,fact.packs,{
						component: pythonHostWheels.name,release: pythonHostWheels.version
						, clients: {"consumer.py": get(inputs.original.clients.python.path)}
						, outputs: {"consumer.py": pythonHostFieldOutput+"\n"}});
					const report=JSON.parse(await readFile(join(reports,route+".execution.json")));
					const proof=checkPythonHostFieldTrial({fact,installed,report},inputs,route,floor,version);
					facts[route]=fact;installs[route]=installed;console.log(key+"/"+route+" verified installed Rack fields "+proof);
				}
				assert.notEqual(facts.ordinary.tree,facts.reviewed.tree);assert.notEqual(facts.ordinary.receipt,facts.reviewed.receipt);
				trials.push({pass,facts,installs,tap: sha256(tap)});guard();
			}
			assert.deepEqual(trials[0].facts,trials[1].facts);assert.deepEqual(trials[0].installs,trials[1].installs);
		}
		const comparison={schemaVersion: 1,candidate: corpusCandidate,verifier,inputs,tools,floors};await writeFile(join(control,"comparison.json"),canonicalJson(comparison),{flag: "wx"});
		console.log("Verified exact CPython Rack field packages "+hash(comparison));
	}
}finally
{await rm(scratch,{recursive: true});}

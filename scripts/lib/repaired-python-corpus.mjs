/** @file Reinstall the six original wheels under both supported Pythons with a named, offline pip requirement. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,isAbsolute,join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths,verifyNativeFiles} from "../../src/build/native-artifacts.mjs";
import {processBuildRunner} from "../../src/build/process-runner.mjs";
import {copiedCleanEnvironment,runCopied} from "../../tests/helpers/copied-fixture-install.mjs";
import {installPythonWheel} from "../../tests/helpers/python-wheel-install.mjs";
import {pythonStructuredInvalidCalls} from "../../tests/helpers/python-structured-callable-install.mjs";
import {pythonFixtures} from "./candidate-python-corpus.mjs";

export const pythonFloorVersions=["3.11.18","3.12.16"];
const stems={callables: "callable",compounds: "compound","structured-callables": "structured-callable"};
/**
 * Check every original typing refusal using the installed public declarations in the given venv.
 *
 * @param cwd - Source-free downstream application.
 * @param python - Interpreter of the installed component.
 * @param checker - Separate pinned mypy interpreter.
 * @param expected - Original suite's refusals and their source hashes.
 */
async function checkTypes(cwd,python,checker,expected)
{
	const files=[];
	for(const [name,body] of Object.entries(pythonStructuredInvalidCalls))
	{
		const source="import lean_structured as api\n"+body+"\n",file="invalid-"+name+".py";
		await writeFile(join(cwd,file),source,{flag: "wx"});files.push({file,name,sourceSha256: sha256(source)});
	}
	const check=args=>processBuildRunner.capture({command: checker,cwd,env: copiedCleanEnvironment,timeoutMs: 120000,args: ["-I","-B","-c",'import resource, runpy, sys; resource.setrlimit(resource.RLIMIT_AS, (1024**3, 1024**3)); sys.argv = ["mypy", *sys.argv[1:]]; runpy.run_module("mypy", run_name="__main__")',"--strict","--no-incremental","--cache-dir=/dev/null","--python-executable",python,...args]});
	const good=await check(["python-typed.py","documentation.py"]);assert.equal(good.stderr,"");assert.equal(good.stdout.trim(),"Success: no issues found in 2 source files");
	let rejected;
	await assert.rejects(()=>check(files.map(f=>f.file)),e=>{
		assert.equal(e.details.exitCode,1);assert.equal(e.details.stderr,"");assert.doesNotMatch(e.details.stdout,/import-not-found|import-untyped|no-any|syntax error/iu);
		const diagnostics=e.details.stdout.split("\n").filter(l=>/^invalid-.*\.py:\d+: error:/u.test(l));
		rejected=files.map(({file,name,sourceSha256})=>{const errors=diagnostics.filter(l=>l.startsWith(file+":")).length;assert.ok(errors>0,name);return {name,sourceSha256,errors};});
		assert.deepEqual(rejected,expected);assert.equal(diagnostics.length,rejected.reduce((n,r)=>n+r.errors,0));return true;
	});
	return rejected;
}
/**
 * Run the original public, typed, fault and documentation clients against a stock named install.
 *
 * @param checkout - Candidate checkout providing only original downstream fixture source.
 * @param suite - Corpus package.
 * @param dir - Original route's closed package handoff.
 * @param row - Outcomes of both original same-product builds.
 */
export async function reinstallPythonCorpus(checkout,suite,dir,row)
{
	const [,name,module]=pythonFixtures[suite],structured=suite==="structured-callables";
	const handoff=join(dir,"handoff"),{packages}=JSON.parse(await readFile(join(handoff,"package-set-receipt.json"))),[pkg]=packages;
	assert.equal(packages.length,1);assert.deepEqual([pkg.name,pkg.target,pkg.version,pkg.requires,pkg.artifacts],[name,"pypi","1.0.0",[],[row.archive]]);
	const archive=join(handoff,row.archive.path);assert.equal(sha256(await readFile(archive)),row.archive.sha256);const sources={},buffers={};
	for(const n of ["python",...structured?["python-values","python-typed","python-faults"]:[]])
	{
		const file=n+".py",b=await readFile(join(checkout,"tests/fixtures/"+stems[suite]+"-consumers",file));buffers[file]=b;sources[file]=sha256(b);
		assert.equal(sources[file],structured?row.facts.floors[0].sources[file]:row.facts.caller,file);
	}
	const checker=process.env.LEAN_BRIDGE_COLLECTION_MYPY_PYTHON;
	if(structured)
	{
		const guide=await readFile(join(checkout,"docs/consume/python.md"),"utf8"),sections=guide.split("### Structured callback values\n");assert.equal(sections.length,2);
		const blocks=[...sections[1].split("\n### ")[0].matchAll(/^```python\n([^]*?)\n```$/gmu)];assert.equal(blocks.length,1);
		buffers["documentation.py"]=blocks[0][1]+"\n";sources["documentation.py"]=sha256(blocks[0][1]);assert.equal(sources["documentation.py"],row.facts.floors[0].documentation.sourceSha256);
		assert.equal(execFileSync(checker,["-I","-B","-m","mypy","--version"],{encoding: "utf8"}).trim(),row.facts.checker);
	}
	const commands=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(commands.length,2);assert.ok(commands.every(isAbsolute));const floors=[];
	for(const [i,base] of commands.entries())
	{
		const root=await mkdtemp(join(tmpdir(),"lb-corpus-pip-")),app=join(root,"app"),moved=join(root,"moved"),expected=row.facts.floors[i],version=pythonFloorVersions[i];
		try
		{
			const install=await installPythonWheel({root: app,archive,python: base,requestName: name});assert.deepEqual([install.python,expected.version,install.requires,install.dependency,install.resolvedOffline],[version,version,[],null,true]);
			const {resolution}=install;assert.deepEqual(resolution.selected,[{name,version: "1.0.0",file: basename(archive),sha256: row.archive.sha256,requested: true}]);
			for(const [f,b] of Object.entries(buffers))await writeFile(join(app,f),b,{flag: "wx"});
			const observations=[];let negatives;
			for(const relocated of [false,true])
			{
				if(relocated)await rename(app,moved);const cwd=relocated?moved:app,command=join(cwd,relative(app,install.command));
				const run=async(...args)=>{const r=await runCopied(command,["-I","-B",...args],cwd);assert.equal(r.stderr,"");return r.stdout;};
				const [site,loaded]=JSON.parse(await run("-c","import json,sysconfig,"+module+";print(json.dumps([sysconfig.get_paths()['purelib'],"+module+".__file__]))"));
				assert.equal(await realpath(site),site);assert.ok(site.startsWith(join(cwd,"venv")+"/"));assert.equal(loaded,join(site,module,"__init__.py"));
				const inner=await readFile(join(site,module,"lean_bridge/package-receipt.json"));assert.equal(sha256(inner),row.inner);
				const {files}=JSON.parse(inner);await verifyNativeFiles(site,files);const owned=Object.keys(files).filter(k=>k.startsWith(module+"/")).map(k=>k.slice(module.length+1));
				const members=[...owned,"lean_bridge/package-receipt.json"].sort();assert.deepEqual(await nativeArtifactPaths(join(site,module)),members);
				const stdout=await run("python.py");let pub=stdout,faults;
				if(structured)
				{
					pub=JSON.parse(stdout);assert.deepEqual(pub,expected.public);
					faults=JSON.parse(await run("python-faults.py"));assert.deepEqual(faults,expected.faults);
					for(const f of ["python-typed.py","documentation.py"])assert.equal(await run(f),"");
					if(relocated)negatives=await checkTypes(cwd,command,checker,expected.negatives);
				}
				else
				{
					// The 3.12 callable client performs two checks that the 3.11 client does not.
					const matches=expected.runs.filter(run=>run.relocated===relocated);assert.equal(matches.length,1);assert.equal(stdout,matches[0].stdout);
				}
				await verifyNativeFiles(site,files);assert.deepEqual(await nativeArtifactPaths(join(site,module)),members);
				observations.push({relocated,public: pub,...structured?{faults,typed: true,documented: true}:{}});
			}
			floors.push({version,interpreter: sha256(await readFile(base)),resolution,inner: row.inner,observations,...structured?{checker: row.facts.checker,negatives}:{}});
		}
		finally
		{await rm(root,{recursive: true});}
	}
	return {archive: row.archive.sha256,sources,floors};
}
/**
 * Invoke the same install under the matching Linux userspace for the wheel's glibc floor.
 *
 * @param checkout - Immutable author and downstream fixture sources.
 * @param suite - Corpus package.
 * @param dir - Original handoff.
 * @param row - Independently verified first-build facts.
 */
export function replayPythonInstall(checkout,suite,dir,row)
{
	const wrapper=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrapper)&&wrapper.every(v=>typeof v==="string"));if(wrapper.length)assert.ok(isAbsolute(wrapper[0]));
	const [exe,...args]=[...wrapper,process.execPath,fileURLToPath(new URL("../reinstall-repaired-python.mjs",import.meta.url)),checkout,suite,dir];
	return JSON.parse(runCleanStockApplication(exe,args,{input: canonicalJson(row),timeout: 900000,maxBuffer: 4<<20}));
}

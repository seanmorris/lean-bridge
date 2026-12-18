/** @file Independent downstream install for the frozen Counting cursor fixture; no compiler, user site or index. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
const base="tests/fixtures/python-sync-iterator/",protocols=[
	["numbers","next","finish","BaseIO"]
	, ["checked","checkedNext","finish","EIO"]
	, ["units","nextUnit","writes","IO"]
];
export const immediatePythonEntry="tests/helpers/python-sync-iterator.mjs";
export const immediatePythonTitle="synchronous iterators publish and run without a task or event loop";
/**
 * Collect the immediate Python caller inputs.
 *
 * @param get - Read a pinned source file by path.
 */
export function immediatePythonInputs(get)
{
	const files=[immediatePythonEntry,...["Counting.lean","client.py","fork.py"].map(n=>base+n),"src/build/canonical-build.mjs","src/release/host-pypi.mjs","tests/helpers/package-set.mjs","LICENSE"];
	return Object.fromEntries(files.map(f=>[f,sha256(get(f))]));
}
/**
 * Check immediate Python binding sites against the expected entries.
 *
 * @param ir - Public binding IR for this author route.
 * @param e - Lean elaboration evidence for the synchronous iterator selection.
 */
export function checkImmediatePythonSites(ir,e)
{
	assert.equal(ir.schemaVersion,3);assert.equal(e.selection.synchronousIO,true);
	assert.deepEqual([e.selection.taskExports,e.selection.asyncIterators],[[],[]]);
	const sites=ir.declarations.filter(d=>d.resultMode==="iterator");assert.equal(sites.length,3);
	return Object.fromEntries(protocols.map(([open,next,close,effect])=>{
		const protocol={open: "Counting."+open,next: "Counting."+next,close: "Counting."+close},hits=sites.filter(d=>d.id==="lean:"+protocol.open);
		assert.equal(hits.length,1);const [d]=hits,x=d.source.extensions;
		assert.deepEqual([d.source.producer,d.source.declaration,x["lean-bridge.dev/pull-protocol"],x["lean-bridge.dev/pull-effect"]],["lean",protocol.open,protocol,effect]);
		assert.ok(!d.effects.includes("async"));assert.ok(e.selection.iterators.some(s=>s.open===protocol.open&&s.next===protocol.next&&s.close===protocol.close));
		if(open==="checked")
{assert.ok(d.failure.errors.includes("error:Step.Counting.checked"));assert.ok(ir.errors.some(v=>v.id==="error:Step.Counting.checked"));}
		return [open,{protocol,effect}];
	}));
}
/**
 * Verify the pip report against the local package feed.
 *
 * @param report - Recorded results for this route.
 * @param packages - Packages supplied to the installed application.
 * @param feed - Local feed containing the prepared packages.
 * @param component - Published component package.
 */
export function checkImmediatePipReport(report,packages,feed,component="lean-counting")
{
	assert.equal(report.version,"1");assert.equal(report.install.length,2);
	const out={};for(const [role,requested,name] of [["runtime",false,"lean-bridge-host-runtime"],["component",true,component]])
	{
		const p=packages.find(p=>p.role===role),matches=report.install.filter(x=>x.metadata.name===name);assert.equal(matches.length,1);
		const x=matches[0],a=p.artifacts[0];assert.deepEqual([p.name,x.metadata.version,x.requested,x.is_direct],[name,p.version,requested,false]);
		assert.equal(x.download_info.archive_info.hashes.sha256,a.sha256);
		assert.equal(fileURLToPath(x.download_info.url),join(feed,a.path));out[role]={name,version: p.version,wheel: a.sha256,requested};
	}return out;
}
/**
 * Run the immediate Python wheel installation.
 *
 * @param python - Python client configuration for the selected host.
 * @param version - Selected package or interpreter version.
 * @param get - Read a pinned source file by path.
 * @param dir - Working directory for the selected host.
 * @param packages - Packages supplied to the installed application.
 * @param packs - Published packages for the application and its peer.
 */
export async function runImmediatePythonInstall(python,version,get,dir,packages,packs)
{
	const clients=Object.fromEntries(["client.py","fork.py"].map(f=>[f,get(base+f)]));
	return runExactPythonInstall(python,version,dir,packages,packs,{component: "lean-counting",release: "1.0.0",clients,outputs: {"client.py": "immediate native pulls, both failure phases, affinity and seven finalizers passed\nshutdown closed the final live cursor exactly once\n","fork.py": "child exit left the owner cursor usable\n"}});
}
/**
 * Install just the named public distribution and verify pip resolved its runtime without caller wiring.
 *
 * @param python - Python client configuration for the selected host.
 * @param version - Selected package or interpreter version.
 * @param dir - Working directory for the selected host.
 * @param packages - Packages supplied to the installed application.
 * @param packs - Published packages for the application and its peer.
 * @param options - Release metadata, clients and expected Python results.
 * @param options.component - Published component package.
 * @param options.release - Release identity from the producer.
 * @param options.clients - Downstream applications selected for this suite.
 * @param options.outputs - Results produced by the installed applications.
 */
export async function runExactPythonInstall(python,version,dir,packages,packs,{component,release,clients,outputs})
{
	const root=await mkdtemp(join(tmpdir(),"lb-installed-python-host-")),py=await realpath(python);
	try
	{
		const app=join(root,"application"),home=join(root,"home");await mkdir(app);await mkdir(home);
		assert.deepEqual(Object.keys(clients).sort(),Object.keys(outputs).sort());
		assert.match(component,/^[a-z][a-z0-9-]*$/u);
		for(const [f,b] of Object.entries(clients))
		{assert.match(f,/^[a-z][a-z_]*\.py$/u);await writeFile(join(app,f),b,{flag: "wx"});}
		const env={LANG: "C.UTF-8",PATH: "/no-compilers",HOME: home,TMPDIR: root,LEAN_NUM_THREADS: "1",PIP_CONFIG_FILE: "/dev/null"};
		const run=(args,cwd)=>execFileSync(py,["-I","-B",...args],{cwd,env,encoding: "utf8",timeout: 120000,maxBuffer: 2<<20,stdio: ["ignore","pipe","pipe"]});
		run(["-m","pip","--isolated","install","--disable-pip-version-check","--no-cache-dir","--no-index","--only-binary=:all:","--ignore-installed","--no-compile","--find-links",join(dir,"archives"),"--report",join(root,"resolved.json"),"--target",join(app,"site"),component+"=="+release],app);
		const resolved=checkImmediatePipReport(JSON.parse(await readFile(join(root,"resolved.json"))),packages,dir,component);
		const preamble='import pathlib,runpy,sys; site=pathlib.Path("site").resolve(); sys.path.insert(0,str(site)); assert sys.version.split()[0]==sys.argv[2]; ';
		// Do not import the package before client.py registers its shutdown observer.
		const exercise=async dir=>{
			for(const p of Object.values(packs))for(const [path,pin] of Object.entries(p.payload))
				assert.equal(sha256(await readFile(join(dir,"site",path))),pin,"changed installed "+path);
			const result={};for(const f of Object.keys(clients))
			{
				const proc=spawnSync(py,["-I","-B","-S","-c",preamble+'runpy.run_path(sys.argv[1],run_name="__main__"); import importlib; mods=[importlib.import_module(n) for n in (sys.argv[3],"lean_bridge_host_runtime")]; assert all(pathlib.Path(m.__file__).resolve().is_relative_to(site) for m in mods)',f,version,component.replaceAll("-","_")],{cwd: dir,env,encoding: "utf8",timeout: 120000,maxBuffer: 2<<20});
				if(proc.error)throw proc.error;assert.equal(proc.status,0,proc.stderr);assert.equal(proc.stderr,"");const text=proc.stdout;
				assert.equal(text,outputs[f]);result[f]=text;
			}return result;
		};
		const cold=await exercise(app),moved=join(root,"relocated application");await rename(app,moved);const relocated=await exercise(moved);assert.deepEqual(relocated,cold);
		return {version,resolved,cold,relocated};
	}finally
	{await rm(root,{recursive: true});}
}

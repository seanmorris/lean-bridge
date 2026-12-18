/** @file Let pip choose both the interpreter ABI and runtime dependency, then run original/boundary callers with no source/feed/tools. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runCheckedJournalChild} from "./lib/stock-python-journal-process.mjs";
const [dir,...pythons]=process.argv.slice(2);assert.equal(pythons.length,2);const input=JSON.parse(await readFile(join(dir,"input.json"))),hash=async p=>sha256(await readFile(p)),run=(cmd,args,cwd,env)=>execFileSync(cmd,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 8<<20}),root=await mkdtemp("/tmp/stock-python-journal-"),results=[];
const inventory=async(root,prefix="")=>{
	const files={};for(const e of await readdir(join(root,prefix),{withFileTypes: true}))
	{
		const p=prefix?prefix+"/"+e.name:e.name,s=await lstat(join(root,p));assert.equal(s.isSymbolicLink(),false);if(s.isDirectory())Object.assign(files,await inventory(root,p));else
		{assert.ok(s.isFile());files[p]={bytes: s.size,sha256: await hash(join(root,p))};}
	}return files;
};
try
{
	for(const [i,python] of pythons.entries())
	{
		const abi=["311","312"][i],version=run(python,["--version"],root,{}).trim();assert.equal(version,i===0?"Python 3.11.18":"Python 3.12.16");const pythonLib=join(dirname(dirname(python)),"lib"),pythonLibrary=join(pythonLib,"libpython"+(i===0?"3.11":"3.12")+".so.1.0"),build=join(root,abi+"-build"),feed=join(build,"feed"),cold=join(root,abi+"-installed"),moved=join(root,abi+"-relocated"),site=join(cold,"site");for(const path of [feed,site])await mkdir(path,{recursive: true});for(const a of input.archives)
		{const from=join(dir,"wheels",a.file);assert.equal(await hash(from),a.sha256);await copyFile(from,join(feed,a.file));}
		const report=join(build,"pip-report.json"),env={PATH: "/usr/bin:/bin",HOME: build,PYTHONNOUSERSITE: "1",PYTHONDONTWRITEBYTECODE: "1",PIP_CONFIG_FILE: "/dev/null"};run(python,["-I","-B","-m","pip","--isolated","--disable-pip-version-check","install","--no-index","--no-cache-dir","--only-binary=:all:","--no-compile","--find-links",feed,"--target",site,"--report",report,"lean-journal==1.0.0"],build,env);const resolved=JSON.parse(await readFile(report));assert.equal(resolved.install.length,2);assert.equal(resolved.install.filter(p=>p.requested).length,1);const selected=resolved.install.map(p=>{
			const name=p.metadata.name.replace(/[-_.]+/gu,"-").toLowerCase(),a=input.selected[abi].find(a=>a.name===name);assert.ok(a);assert.deepEqual([p.metadata.version,p.requested,p.is_direct,p.is_yanked,fileURLToPath(p.download_info.url),p.download_info.archive_info.hashes.sha256],[a.version,a.requested,false,false,join(feed,a.file),a.sha256]);return a;
		}).sort((a,b)=>Number(b.requested)-Number(a.requested));assert.deepEqual(selected,input.selected[abi]);const published=input.files[abi],actual=await inventory(site);
		const records=Object.keys(published).filter(p=>p.endsWith(".dist-info/RECORD")),added=records.flatMap(p=>[p.replace(/RECORD$/u,"INSTALLER"),...p.startsWith("lean_journal-")?[p.replace(/RECORD$/u,"REQUESTED")]:[]]);assert.deepEqual(Object.keys(actual).sort(),[...Object.keys(published),...added].sort());for(const [path,id] of Object.entries(published))if(!records.includes(path))assert.deepEqual(actual[path],id,path);for(const path of added)assert.equal(await readFile(join(site,path),"utf8"),path.endsWith("INSTALLER")?"pip\n":"");for(const record of records)
		{
			const rows=(await readFile(join(site,record),"utf8")).split(/\r?\n/u).filter(Boolean).map(l=>l.split(",")),prefix=record.slice(0,record.indexOf("/")+1),module=record.startsWith("lean_journal-")?"lean_journal/":"lean_bridge_host_runtime/",expected=Object.keys(actual).filter(n=>n.startsWith(prefix)||n.startsWith(module)).sort();assert.deepEqual(rows.map(r=>r[0]).sort(),expected);for(const [path,sum,size] of rows)
			{if(path===record)assert.deepEqual([sum,size],["",""]);else assert.deepEqual([sum,size],["sha256="+Buffer.from(actual[path].sha256,"hex").toString("base64url"),String(actual[path].bytes)]);}
		}
		for(const [id,file] of Object.entries(input.callers))
		{const from=join(dir,id+".py");assert.equal(await hash(from),file);await copyFile(from,join(cold,id+".py"));}await rm(build,{recursive: true});await assert.rejects(lstat(build),{code: "ENOENT"});const observations={};for(const [phase,app] of [["installed",cold],["relocated",moved]])
		{
			if(phase==="relocated")
			{await rename(cold,moved);await assert.rejects(lstat(cold),{code: "ENOENT"});}assert.deepEqual(await inventory(join(app,"site")),actual);const programs={};for(const id of ["original","boundary"])
			{
				await writeFile(join(app,"state"),"open");const receipt=join(app,"observed.json"),stdout=runCheckedJournalChild(python,["-S","-B",join(app,"observe.py"),join(app,id+".py"),join(app,"site"),receipt,JSON.stringify(input.libraries[abi]),pythonLibrary],app,{PATH: "/unavailable",HOME: app,PYTHONPATH: join(app,"site"),PYTHONNOUSERSITE: "1",PYTHONDONTWRITEBYTECODE: "1",LD_LIBRARY_PATH: pythonLib,LEAN_PATH: "/unavailable",LEAN_SYSROOT: "/unavailable",TMPDIR: app,LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"},{abi,id}),observed=JSON.parse(await readFile(receipt));assert.deepEqual(observed,{libraries: input.libraries[abi],pythonLibrary: await hash(pythonLibrary),api: "lean_journal/__init__.py",runtime: "lean_bridge_host_runtime/__init__.py"});assert.equal(await readFile(join(app,"state"),"utf8"),"closed");await rm(receipt);assert.deepEqual((await readdir(app)).sort(),["boundary.py","observe.py","original.py","site","state"]);if(id==="original")assert.equal(stdout,"");else assert.deepEqual(JSON.parse(stdout),{counts: [0,4294967295,0,7],io_errors: 2,recovered: 7,rejected: 4,typed: 8,unicode_rejected: true,wrong_thread: true});programs[id]={caller: input.callers[id],stdout,state: "closed",observed};
			}observations[phase]=programs;
		}assert.deepEqual(observations.installed,observations.relocated);results.push({abi,version,python: await hash(python),pythonLibrary: await hash(pythonLibrary),pip: resolved.pip_version,requested: ["lean-journal==1.0.0"],selected,files: actual,sourceRemoved: true,observations});await rm(moved,{recursive: true});
	}console.log(canonicalJson({route: input.route,callers: input.callers,archives: input.archives,floors: results}));
}finally
{await rm(root,{recursive: true});}

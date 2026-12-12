/** @file Ask stock cpanm to select the runtime from an offline mirror when only the component is requested. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {archiveDigest} from "./candidate-oracle-handoff.mjs";

/**
 * Index exactly the two published modules, without changing their original archive bytes.
 *
 * @param packages - Verified release package-set entries.
 * @param module - Requested public module (never the runtime).
 */
export function cpanMirrorEntries(packages,module)
{
	assert.match(module,/^LeanBridge::[A-Za-z]\w*$/u);assert.notEqual(module,"LeanBridge::Runtime");
	assert.deepEqual(packages.map(p=>p.role).sort(),["component","runtime"]);
	const rows=packages.map(p=>{
		const name=p.role==="runtime"?"LeanBridge::Runtime":module;assert.equal(p.name,name.replaceAll("::","-"));
		assert.deepEqual([p.ecosystem,p.target],["cpan","cpan"]);assert.match(p.version,/^\d+\.\d+$/u);
		assert.equal(p.artifacts.length,1);const [a]=p.artifacts,dist=p.name+"-"+p.version,base=dist+".tar.gz";
		assert.equal(a.path,"archives/"+base);assert.match(a.sha256,/^[a-f0-9]{64}$/u);
		return {module: name,version: p.version,dist,role: p.role,path: a.path,file: "L/LB/LBRIDGE/"+base,sha256: a.sha256};
	});
	const rt=packages.find(p=>p.role==="runtime");assert.deepEqual(rt.requires,[]);
	assert.deepEqual(packages.find(p=>p.role==="component").requires,[{name: rt.name,version: rt.version,ecosystem: "cpan"}]);
	return rows.sort((a,b)=>a.module.localeCompare(b.module,"en"));
}

/**
 * Check cpanm's stage outcomes. A preinstalled module or explicit runtime install does not qualify.
 *
 * @param stdout - Original cpanm output.
 * @param entries - Verified index rows.
 */
export function cpanResolverOutcomes(stdout,entries)
{
	const lines=stdout.trim().split(/\r?\n/u);
	assert.deepEqual(lines.filter(s=>s.startsWith("--> Working on ")),["component","runtime"].map(k=>"--> Working on "+entries.find(e=>e.role===k).module));
	assert.deepEqual(lines.filter(s=>s.startsWith("Fetching ")),["component","runtime"].map(k=>"Fetching file://<offline-mirror>/authors/id/"+entries.find(e=>e.role===k).file+" ... OK"));
	assert.ok(lines.includes("==> Found dependencies: LeanBridge::Runtime"),"cpanm did not resolve the shared runtime");
	const installed=lines.filter(s=>s.startsWith("Successfully installed ")).map(s=>s.slice("Successfully installed ".length));
	assert.deepEqual(installed,["runtime","component"].map(k=>entries.find(e=>e.role===k).dist));
	assert.equal(lines.at(-1),"2 distributions installed");return installed;
}

/**
 * The mirror and package-manager cache disappear before the public caller runs.
 * Only the returned prefix remains. The caller and XS trace checks run separately.
 *
 * @param input - Fresh target, selected interpreter, restricted tool PATH and verified package pair.
 */
export async function resolveCpanComponent(input)
{
	const {root,prefix,command,mode,environment,packages,handoff,module,runCopied}=input;
	const entries=cpanMirrorEntries(packages,module),work=await mkdtemp(join(root,"cpanm-"));
	try
	{
		const mirror=join(work,"mirror"),cache=join(work,"cache"),home=join(work,"home");
		for(const p of [join(mirror,"modules"),join(mirror,"authors/id/L/LB/LBRIDGE"),cache,home,prefix])await mkdir(p,{recursive: true});
		assert.deepEqual(await readdir(prefix),[]);
		const body=entries.map(e=>[e.module,e.version,e.file].join(" ")).join("\n")+"\n";
		const index="File: 02packages.details.txt\nDescription: Isolated two-archive CPAN acceptance mirror\nLine-Count: 2\n\n"+body;
		await writeFile(join(mirror,"modules/02packages.details.txt.gz"),gzipSync(index),{flag: "wx"});
		for(const e of entries)
		{
			const f=join(mirror,"authors/id",e.file);await copyFile(join(handoff,e.path),f,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);
			assert.equal(await archiveDigest(f),e.sha256);
		}
		const url=pathToFileURL(mirror).href,env={...environment,HOME: home,PERL_CPANM_HOME: cache,LEAN_BRIDGE_PERL_INSTALL_MODE: mode,LC_ALL: "C"};
		const installer="/usr/bin/cpanm",args=["-I/usr/share/perl5",installer,"--from",url,"--local-lib-contained",prefix,module];
		const run=await runCopied(command,args,work,env).catch(async e=>{
			const log=await readFile(join(cache,"build.log"),"utf8").catch(()=>"");
			throw new Error("Offline component-only installation failed: "+log.slice(-5500),{cause: e});
		});
		const output=run.stdout.replaceAll(url,"file://<offline-mirror>"),installed=cpanResolverOutcomes(output,entries);
		return {requested: [module],installed,index: sha256(index),entries,installer: await archiveDigest(installer),frontend: await archiveDigest("/usr/share/perl5/App/cpanminus/script.pm"),output,source: sha256(canonicalJson(entries))};
	}
	finally
	{await rm(work,{recursive: true,force: true});}
}

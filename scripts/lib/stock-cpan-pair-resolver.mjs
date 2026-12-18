/** @file Resolve both public host-record components with one automatic shared runtime using stock offline cpanm. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {archiveDigest} from "./candidate-oracle-handoff.mjs";
export const stockCpanPairModules=["LeanBridge::Gauge","LeanBridge::Inspector"];
/**
 * Keep both independently published components and their common exact runtime, without changing archive bytes.
 *
 * @param packages - Actual verified Gauge, Inspector and common runtime package-set entries.
 */
export function cpanPairEntries(packages)
{
	assert.equal(packages.length,3);assert.deepEqual(packages.map(p=>p.name).sort(),["LeanBridge-Gauge","LeanBridge-Inspector","LeanBridge-Runtime"]);const runtime=packages.find(p=>p.role==="runtime");assert.ok(runtime);assert.deepEqual(runtime.requires,[]);const entries=packages.map(p=>{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity],["cpan","cpan","native-perl-host-v1",runtime.runtimeIdentity]);assert.equal(p.role,p===runtime?"runtime":"component");const module=p.name.replaceAll("-","::");assert.ok([...stockCpanPairModules,"LeanBridge::Runtime"].includes(module));assert.equal(p.artifacts.length,1);const [a]=p.artifacts,dist=p.name+"-"+p.version;assert.match(p.version,/^\d+\.\d+$/u);assert.deepEqual(p.requires,p===runtime?[]:[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]);assert.equal(a.path,"archives/"+dist+".tar.gz");assert.match(a.sha256,/^[a-f0-9]{64}$/u);return {module,version: p.version,role: p.role,dist,path: a.path,file: "L/LB/LBRIDGE/"+dist+".tar.gz",sha256: a.sha256};
	});return entries.sort((a,b)=>a.module.localeCompare(b.module,"en"));
}
/**
 * Derive the exact three-module index without inserting a direct runtime request.
 *
 * @param entries - Verified three-module mirror rows.
 */
export function cpanPairIndex(entries)
{
	return "File: 02packages.details.txt\nDescription: Isolated three-archive CPAN host-field mirror\nLine-Count: 3\n\n"+entries.map(e=>[e.module,e.version,e.file].join(" ")).join("\n")+"\n";
}
/**
 * Require both user-requested components and precisely one automatically installed runtime.
 *
 * @param stdout - Actual cpanm output with only its private mirror URL normalized.
 * @param entries - Authenticated three-module mirror index.
 */
export function cpanPairOutcomes(stdout,entries)
{
	const lines=stdout.trim().split(/\r?\n/u),byModule=new Map(entries.map(e=>[e.module,e])),worked=[stockCpanPairModules[0],"LeanBridge::Runtime",stockCpanPairModules[1]];assert.deepEqual(lines.filter(l=>l.startsWith("--> Working on ")),worked.map(m=>"--> Working on "+m));assert.deepEqual(lines.filter(l=>l.startsWith("Fetching ")),worked.map(m=>"Fetching file://<offline-mirror>/authors/id/"+byModule.get(m).file+" ... OK"));assert.ok(lines.includes("==> Found dependencies: LeanBridge::Runtime"));const installed=lines.filter(l=>l.startsWith("Successfully installed ")).map(l=>l.slice("Successfully installed ".length));assert.deepEqual(installed,["LeanBridge::Runtime",...stockCpanPairModules].map(m=>byModule.get(m).dist));assert.equal(lines.at(-1),"3 distributions installed");return installed;
}
/**
 * A fresh prefix and private mirror/cache are removed before any original public application executes.
 *
 * @param input - Actual selected Perl, original archive paths, forced XS mode and restricted downstream tools.
 */
export async function resolveCpanPair(input)
{
	const {root,prefix,command,mode,environment,packages,archives,runCopied}=input,entries=cpanPairEntries(packages),work=await mkdtemp(join(root,"cpanm-pair-"));try
	{
		const mirror=join(work,"mirror"),cache=join(work,"cache"),home=join(work,"home");for(const path of [join(mirror,"modules"),join(mirror,"authors/id/L/LB/LBRIDGE"),cache,home,prefix])await mkdir(path,{recursive: true});assert.deepEqual(await readdir(prefix),[]);const index=cpanPairIndex(entries);await writeFile(join(mirror,"modules/02packages.details.txt.gz"),gzipSync(index),{flag: "wx"});for(const e of entries)
		{
			const source=archives[e.module];assert.equal(await archiveDigest(source),e.sha256);const dest=join(mirror,"authors/id",e.file);await copyFile(source,dest,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);assert.equal(await archiveDigest(dest),e.sha256);
		}const url=pathToFileURL(mirror).href,env={...environment,HOME: home,PERL_CPANM_HOME: cache,LEAN_BRIDGE_PERL_INSTALL_MODE: mode,LC_ALL: "C"},installer="/usr/bin/cpanm",args=["-I/usr/share/perl5",installer,"--from",url,"--local-lib-contained",prefix,...stockCpanPairModules],r=await runCopied(command,args,work,env).catch(async error=>{
			const log=await readFile(join(cache,"build.log"),"utf8").catch(()=>"");throw new Error("Offline Gauge/Inspector component-only install failed: "+log.slice(-10000),{cause: error});
		}),output=r.stdout.replaceAll(url,"file://<offline-mirror>"),installed=cpanPairOutcomes(output,entries);return {requested: stockCpanPairModules,entries,index: sha256(index),source: sha256(canonicalJson(entries)),installed,output,toolStderr: r.stderr.replaceAll(url,"file://<offline-mirror>").replaceAll(work,"<cpanm-work>"),installer: await archiveDigest(installer),frontend: await archiveDigest("/usr/share/perl5/App/cpanminus/script.pm")};
	}finally
	{await rm(work,{recursive: true});}
}
/**
 * Independently recheck actual resolution instead of accepting a claimed successful command.
 *
 * @param record - Complete actual stock resolver record.
 * @param packages - Three independently verified package entries.
 * @param tools - Source-pinned cpanm executable/frontend digests.
 */
export function checkCpanPairResolution(record,packages,tools)
{
	const entries=cpanPairEntries(packages);assert.deepEqual(record.requested,stockCpanPairModules);assert.deepEqual(record.entries,entries);assert.equal(record.index,sha256(cpanPairIndex(entries)));assert.equal(record.source,sha256(canonicalJson(entries)));assert.deepEqual(record.installed,cpanPairOutcomes(record.output,entries));assert.equal(typeof record.toolStderr,"string");for(const [key,path]of [["installer","/usr/bin/cpanm"],["frontend","/usr/share/perl5/App/cpanminus/script.pm"]])
	{assert.match(record[key],/^[a-f0-9]{64}$/u);assert.equal(tools.filter(v=>v===record[key]+"  "+path).length,1);}
}

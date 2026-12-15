/** @file Runs offline with only MRI, its stock package tools, the original gem and the two public application files. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,rename,rm} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installFinContainerEdgeRuby,runFinContainerEdgeRuby} from "../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {installNamedReleaseGem} from "./lib/successor-scripting-null-install.mjs";
const [command,file,digest,src,bounds,...extra]=process.argv.slice(2);assert.ok(bounds&&!extra.length);
const version=execFileSync(command,["--version"],{encoding: "utf8"}).trim();assert.match(version,/^ruby 3\.3\.12 /u);
const tmp=await mkdtemp("/tmp/lb-structural-ruby-");
try
{
	const root=join(tmp,"app"),moved=join(tmp,"relocated application"),feed=join(tmp,"gems");await mkdir(feed);await mkdir(root);
	const archive=join(feed,basename(file));await copyFile(file,archive);assert.equal(sha256(await readFile(archive)),digest);
	const {context,resolution}=await installFinContainerEdgeRuby({command,gemCommand: join(dirname(command),"gem"),root,archive,archiveSha256: digest,installByName: i=>installNamedReleaseGem("structuralsubtypes",i)});
	await rm(feed,{recursive: true});const applications=[src,bounds];for(const [i,n] of applications.entries())await copyFile(n,join(root,i+".rb"));
	const runs=[];for(const p of [root,moved])
	{
		if(p===moved)
		{await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});}
		const outputs=[];for(const i of [0,1])
		{
			const v=await runFinContainerEdgeRuby({...context,gems: join(p,"gems")},[i+".rb"],p);assert.equal(v.stderr,"");outputs.push(v.stdout);
		}runs.push(outputs);
	}
	assert.deepEqual(runs[0],runs[1]);
	console.log(canonicalJson({
		version
		, interpreter: sha256(await readFile(command))
		, rubyGemsLibyaml: sha256(await readFile("/usr/lib/x86_64-linux-gnu/libyaml-0.so.2"))
		, archive: digest
		, sources: await Promise.all(applications.map(async p=>sha256(await readFile(p))))
		, inner: sha256(context.receiptBytes)
		, files: context.expectedSha256
		, resolution
		, runs}));
}finally
{await rm(tmp,{recursive: true});}

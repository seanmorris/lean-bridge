/** @file Keep Maven replay bounded and reject archive mix-ups before visiting any build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {sharedJvmPaths} from "../scripts/lib/repaired-jvm-shared-archives.mjs";
import {jvmArchiveMembers,replayJvmArchive} from "../scripts/lib/successor-jvm-archive.mjs";

const names=["comparison.json","suite/first/a.jar","suite/second/a.jar"];
const listing=(ns,sizes=[])=>ns.map((n,i)=>(sizes[i]??4)+"  2026-12-01 12:01  "+n).join("\n");
const inspect=(ns,listed=ns,sizes)=>jvmArchiveMembers(ns.join("\n")+"\n",listing(listed,sizes),["suite"]);
test("compact Maven replay requires the logged manifest and every original package byte",async t=>{
	const root=await mkdtemp(join(tmpdir(),"jvm-compact-test-"));t.after(()=>rm(root,{recursive: true}));
	const fixture="callables",paths=sharedJvmPaths(fixture),manifest=fixture+"/second/shared-archives.json";
	const refs=Object.fromEntries(paths.map(p=>[p,{bytes: Buffer.byteLength(p),sha256: sha256(p)}]));
	const raw=canonicalJson(refs),logged={[fixture]: sha256(raw)},original=p=>fixture+"/first/"+p;
	const put=async(path,data)=>{
		const f=join(root,path);await mkdir(dirname(f),{recursive: true});await writeFile(f,data);
	};
	for(const p of paths)await put(original(p),p);
	await put(manifest,raw);await put("comparison.json","{}");let attempt=0;
	const replay=async(ns,hashes,visit=()=>{})=>{
		const zip=join(root,"trial-"+(++attempt)+".zip");execFileSync("zip",["-q",zip,...ns],{cwd: root});
		const b=await readFile(zip);return replayJvmArchive({size_in_bytes: b.length,digest: "sha256:"+sha256(b)},zip,[fixture],visit,hashes);
	};
	const ns=["comparison.json",manifest,...paths.map(original)],passes=[];
	await replay(ns,logged,async(f,pass,dir)=>{
		assert.equal(f,fixture);passes.push(pass);
		for(const p of paths)assert.equal(await readFile(join(dir,p),"utf8"),p);
	});assert.deepEqual(passes,["first","second"]);
	await assert.rejects(replay(ns,undefined));
	await assert.rejects(replay(ns,{[fixture]: "0".repeat(64)}));
	await assert.rejects(replay(ns.slice(0,-1),logged));
	const p=paths[0],duplicate=fixture+"/second/"+p;await put(duplicate,p);
	await assert.rejects(replay([...ns,duplicate],logged));
	await put(original(p),"x".repeat(p.length));await assert.rejects(replay(ns,logged));
	await put(original(p),p);const incomplete=canonicalJson(Object.fromEntries(Object.entries(refs).slice(1)));
	await put(manifest,incomplete);await assert.rejects(replay(ns,{[fixture]: sha256(incomplete)}));
});
test("Maven inventory requires exactly the declared fixtures, passes and member lengths",()=>{
	assert.deepEqual([...inspect(names).sizes],[["suite/first",4],["suite/second",4]]);
	for(const invalid of [[...names,names[2]],[...names,"extra/first/b"],[...names,"suite/third/b"],[...names,"suite/first/../b"],[...names,"unused/"],names.slice(1),names.slice(0,2)])
		assert.throws(()=>inspect(invalid));
	assert.throws(()=>inspect(names,names.slice(0,2)));
	assert.throws(()=>inspect(names,names,[2,64*1024**2+1,3]));
});

test("replay authenticates the original ZIP and removes each expanded pass before the next",async()=>{
	const root=await mkdtemp(join(tmpdir(),"jvm-archive-test-")),zip=join(root,"input.zip");
	try
	{
		for(const pass of ["first","second"])await mkdir(join(root,"suite",pass),{recursive: true});
		for(const path of names)await writeFile(join(root,path),path);
		execFileSync("zip",["-q",zip,...names],{cwd: root});
		const bytes=await readFile(zip),a={size_in_bytes: bytes.length,digest: "sha256:"+sha256(bytes)};
		const seen=[];let prior;
		const raw=await replayJvmArchive(a,zip,["suite"],async(f,pass,dir)=>{
			if(prior)await assert.rejects(stat(prior),{code: "ENOENT"});
			assert.equal(await readFile(join(dir,"a.jar"),"utf8"),f+"/"+pass+"/a.jar");
			prior=dir;seen.push(pass);
		});
		assert.equal(raw.toString(),"comparison.json");assert.deepEqual(seen,["first","second"]);
		await assert.rejects(stat(prior),{code: "ENOENT"});
		let visited=false;
		await assert.rejects(replayJvmArchive({...a,digest: "sha256:"+"a".repeat(64)},zip,["suite"],()=>{visited=true;}));
		assert.equal(visited,false);
	}
	finally
	{await rm(root,{recursive: true,force: true});}
});

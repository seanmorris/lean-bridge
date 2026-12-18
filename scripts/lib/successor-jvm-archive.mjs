/** @file Stream one authenticated Maven build at a time without retaining six expanded JAR handoffs. */
import assert from "node:assert/strict";
import {execFileSync,spawn} from "node:child_process";
import {once} from "node:events";
import {createWriteStream} from "node:fs";
import {mkdir,mkdtemp,readFile,realpath,rm,stat,statfs} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {callbackSubtypeHostedDigest} from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import {copyCandidateZip,downloadOwnedCandidateZip} from "./owned-candidate-replay.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {sharedJvmPaths} from "./repaired-jvm-shared-archives.mjs";

const mib=1024**2,available=async root=>{const s=await statfs(root);return s.bavail*s.bsize;};
const list=(zip,flags)=>execFileSync("/usr/bin/unzip",[...flags,zip],{encoding: "utf8",maxBuffer: 2*mib,env: {...process.env,LC_ALL: "C"}});
const copyMember=async(zip,member,dest,bytes)=>{
	await mkdir(dirname(dest),{recursive: true});const child=spawn("/usr/bin/unzip",["-p",zip,member],{stdio: ["ignore","pipe","inherit"]});
	try
	{
		const [[code]]=await Promise.all([once(child,"close"),copyCandidateZip(child.stdout,createWriteStream(dest,{flags: "wx"}),bytes)]);
		assert.equal(code,0,member);
	}
	finally
	{child.kill();}
};
/**
 * Accept only literal regular-file destinations inside the expected fixture and pass.
 * The extractor writes bytes to new files; it never restores archived symlinks or permissions.
 *
 * @param names - Literal central-directory names from unzip -Z1.
 * @param listing - Member sizes from the same authenticated ZIP.
 * @param fixtures - Exact fixture group names allowed by this producer.
 */
export function jvmArchiveMembers(names,listing,fixtures)
{
	const paths=names.trimEnd().split("\n");assert.ok(paths.length<1500&&paths.length===new Set(paths).size);
	for(const p of paths)assert.match(p,/^(?:[a-zA-Z0-9_.@+-]+\/)*[a-zA-Z0-9_.@+-]+\/?$/u);
	const entries=new Map(),sizes=new Map(fixtures.flatMap(f=>["first","second"].map(p=>[f+"/"+p,0])));
	for(const line of listing.split("\n"))
	{
		const match=/^\s*(\d+)\s+\d{2,4}-\d\d-\d{2,4}\s+\d\d:\d\d\s+([^\s]+)$/u.exec(line);if(!match)continue;
		const n=Number(match[1]),path=match[2];assert.ok(!entries.has(path)&&Number.isSafeInteger(n)&&n>=0&&n<=64*mib);
		assert.ok(path.split("/").every(s=>s!=="."&&s!==".."));
		entries.set(path,n);
		if(path.endsWith("/"))
		{assert.equal(n,0);continue;}
		if(path==="comparison.json")
		{assert.ok(n>0&&n<mib);continue;}
		const [f,p,...rest]=path.split("/"),key=f+"/"+p;assert.ok(sizes.has(key)&&rest.length>0,path);
		sizes.set(key,sizes.get(key)+n);
	}
	assert.deepEqual([...entries.keys()].sort(),paths.sort());assert.ok(entries.has("comparison.json"));
	for(const path of paths.filter(p=>p.endsWith("/")))assert.ok(paths.some(f=>!f.endsWith("/")&&f.startsWith(path)),path);
	for(const n of sizes.values())assert.ok(n>0&&n<=192*mib,"Unexpected Maven pass size");
	return {entries,sizes};
}
/**
 * Authenticate the whole upload before accessing a member. Release each pass before the next one.
 *
 * @param artifact - GitHub upload with authenticated ID, size and digest.
 * @param saved - Optional original ZIP retained by its owner.
 * @param fixtures - Exact fixture keys.
 * @param visit - Called once per independently extracted fixture/pass.
 * @param shared - Optional map of second-pass manifest digests taken from the authenticated producer log.
 */
export async function replayJvmArchive(artifact,saved,fixtures,visit,shared)
{
	const tmp=tmpdir(),n=artifact.size_in_bytes;assert.ok(Number.isSafeInteger(n)&&n>0&&n<=768*mib);assert.match(artifact.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(await available(tmp)>(saved?0:n)+320*mib,"Insufficient space to replay Maven archive");
	const scratch=await mkdtemp(join(tmp,"lb-maven-corpus-"));
	try
	{
		const zip=saved?await realpath(saved):join(scratch,"original.zip");if(!saved)await downloadOwnedCandidateZip(artifact,zip);
		assert.equal((await stat(zip)).size,n);assert.equal("sha256:"+await callbackSubtypeHostedDigest(zip),artifact.digest);
		const {entries,sizes}=jvmArchiveMembers(list(zip,["-Z1"]),list(zip,["-l"]),fixtures);
		if(shared)assert.deepEqual(Object.keys(shared).sort(),[...fixtures].sort());
		for(const [key,size] of sizes)
		{
			const [fixture,pass]=key.split("/"),manifest=key+"/shared-archives.json";
			if(shared&&pass==="second")assert.ok(entries.get(manifest)>0&&entries.get(manifest)<4096);
			else assert.ok(!entries.has(manifest));
			assert.ok(await available(tmp)>size+128*mib);
			const dir=await mkdtemp(join(scratch,"pass-"));
			try
			{
				for(const [p,len] of entries)
				{
					if(!p.startsWith(key+"/")||p.endsWith("/"))continue;
					await copyMember(zip,p,join(dir,p.slice(key.length+1)),len);
				}
				if(shared&&pass==="second")
				{
					const raw=await readFile(join(dir,"shared-archives.json"));assert.equal(sha256(raw),shared[fixture]);
					const refs=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(refs));
					const paths=sharedJvmPaths(fixture);assert.deepEqual(Object.keys(refs).sort(),paths.sort());
					let expanded=size;
					for(const path of paths)
					{
						const {bytes,sha256: hash}=refs[path],original=fixture+"/first/"+path;
						assert.deepEqual(Object.keys(refs[path]).sort(),["bytes","sha256"]);assert.match(hash,/^[0-9a-f]{64}$/u);
						assert.ok(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=64*mib);
						assert.equal(entries.get(original),bytes);assert.ok(!entries.has(key+"/"+path));
						expanded+=bytes;assert.ok(expanded<=192*mib&&await available(tmp)>bytes+128*mib);
						const dest=join(dir,path);await copyMember(zip,original,dest,bytes);assert.equal(await callbackSubtypeHostedDigest(dest),hash);
					}
				}
				await visit(fixture,pass,dir);
			}
			finally
			{await rm(dir,{recursive: true,force: true});}
		}
		const raw=execFileSync("/usr/bin/unzip",["-p",zip,"comparison.json"],{maxBuffer: mib});assert.equal(raw.length,entries.get("comparison.json"));return raw;
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}

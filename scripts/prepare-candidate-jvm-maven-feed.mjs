/** @file Fetch only pinned third-party inputs on a cold cache; check the whole feed even on a cache hit. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {lstat,readFile,writeFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {buildLockedMavenFeed,lockedMavenRecord,readMavenLock} from "./lib/candidate-jvm-maven-prerequisites.mjs";
const [path,...extra]=process.argv.slice(2);assert.ok(path&&!extra.length);
const record=lockedMavenRecord(await readMavenLock()),run=promisify(execFile);
const existing=await lstat(path).catch(e=>{if(e.code!=="ENOENT")throw e;return null;});
if(existing)
{assert.ok(existing.isFile()&&existing.size<=24*1024**2);assert.equal(sha256(await readFile(path)),record.sha256);}
else
{
	const roots=["https://repo.maven.apache.org/maven2/","https://maven-central.storage-download.googleapis.com/maven2/"];
	/**
	 * Retrieve a Maven dependency from the pinned repository.
	 *
	 * @param p - Dependency path.
	 * @param v - Expected file metadata.
	 */
	async function receive(p,v)
	{
		for(const [i,root] of roots.entries())
		{
			try
			{
				const {stdout}=await run("curl",["--fail","--silent","--show-error","--proto","=https","--connect-timeout","4","--max-time","15","--max-filesize",String(v.bytes),root+p],{encoding: "buffer",timeout: 18000,maxBuffer: v.bytes+4096});
				assert.equal(stdout.length,v.bytes);assert.equal(sha256(stdout),v.sha256);return stdout;
			}catch(e)
			{if(i===roots.length-1)throw Error("Could not obtain locked Maven member "+p,{cause: e});}
		}
	}
	await writeFile(path,await buildLockedMavenFeed(record,receive),{flag: "wx"});
}
console.log("Verified third-party Maven feed: "+record.sha256+" (460 files, no project packages)");

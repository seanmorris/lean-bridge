/** @file Populate an absent, offline Maven seed from the authenticated third-party-only feed. */
import assert from "node:assert/strict";
import {lstat,mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {readMavenLock,lockedMavenRecord,verifyMavenSeedMembers} from "./lib/candidate-jvm-maven-prerequisites.mjs";
const [archive,dir,...rest]=process.argv.slice(2);assert.ok(archive&&dir&&!rest.length);
const record=lockedMavenRecord(await readMavenLock()),s=await lstat(archive);assert.ok(s.isFile()&&s.size>0&&s.size<=24*1024**2);
const members=verifyMavenSeedMembers(await readFile(archive),record);
await mkdir(dir);for(const [p,b] of members)
{const path=join(dir,p);await mkdir(dirname(path),{recursive: true});await writeFile(path,b,{flag: "wx"});}
console.log("Verified "+members.size+" locked third-party Maven files; no candidate packages in the seed");

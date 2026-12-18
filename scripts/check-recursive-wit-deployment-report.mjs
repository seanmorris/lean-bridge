/** @file Diagnose original recursive WIT installation reports without granting release credit. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRecursiveWitDeployment,recursiveWitReference} from "./lib/successor-wit-recursive-sdk.mjs";

const [path,...extra]=process.argv.slice(2);assert.ok(path&&!extra.length,"Pass the original wit-packages.json report");
const raw=await readFile(path),r=JSON.parse(raw),prior=await recursiveWitReference();
assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.schemaVersion,r.mixed,r.compiledLean,r.installedPackage,r.observations.map(s=>s.reviewed)],[1,false,true,true,[false,true]]);
for(const [i,entry] of r.observations.entries())
{
	checkRecursiveWitDeployment(entry,prior[i]);const v=entry.installed;
	console.log(prior[i].path+": "+v.observations[0].values.checks+" value checks; "+Object.keys(v.stages.moved.providers).length+" public programs resolved the six moved SDK libraries");
}
console.log("Local diagnostic only; no credit without independent original archives. Report SHA-256: "+sha256(raw));

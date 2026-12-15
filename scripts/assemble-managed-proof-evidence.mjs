/** @file Assemble one managed group only after both authenticated stock replays have completed. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedProofPositions} from "./lib/repaired-managed-proof-inventory.mjs";
import {nugetStampWitness} from "./lib/managed-proof-nuget-stamp.mjs";
const [root,group,output,...extra]=process.argv.slice(2);
assert.ok(root&&["jvm","dotnet"].includes(group)&&output&&!extra.length);
/**
 * Decode a retained record and reject bytes that are not canonical JSON.
 *
 * @param p - Path to the retained JSON record.
 */
async function read(p){const raw=await readFile(join(root,p),"utf8"),o=JSON.parse(raw);assert.equal(raw,canonicalJson(o));return o;}
const releases={};
for(const key of ["earlier","repaired"])
{
	const dir=key+"-"+group;
	releases[key]={producer: await read(join(dir,"producer.json")),application: await read(dir+".json")};
	if(group==="dotnet")
	{
		const {producer,application}=releases[key];releases[key].assemblyStamps=[];
		for(const app of application.installs)releases[key].assemblyStamps.push(await nugetStampWitness(
			join(root,dir,app.route,"handoff",app.archives[0].path),producer.product,app.clients.dotnet));
	}
}
const positions=managedProofPositions(group,releases,new Set());
const raw=canonicalJson({group,releases,positions});await writeFile(output,raw,{flag: "wx"});
console.log(group,positions.length,sha256(raw));

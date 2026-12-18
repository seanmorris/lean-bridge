/** @file Collect controlled HostNull builds and the four separate NuGet packet replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nugetPathAudit} from "./lib/stock-nuget-path-audit.mjs";

const [dir,out,...extra]=process.argv.slice(2),packets={};
assert.ok(out&&!extra.length);
const read=async name=>{
	const bytes=await readFile(join(dir,name+".json"),"utf8"),record=JSON.parse(bytes);
	assert.equal(canonicalJson(record),bytes);return record;
};
for(const suite of ["aliases","variants"])for(const mode of ["control","installs"])
{
	const key="nuget-packets-"+suite+"-"+mode;packets[key]=await read(key);
}
const audit=await nugetPathAudit({hostNull: await read("nuget-null-paths"),packets},true);
const bytes=canonicalJson(await nugetPathAudit(audit));
await writeFile(out,bytes,{flag: "wx"});console.log("Verified fresh client deployment manifests",sha256(bytes));

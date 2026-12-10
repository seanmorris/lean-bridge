/** @file Exercise two retained clean Watch builds; requires downstream tools, no producer checkout. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {lstat,mkdir,readFile,realpath,stat,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson} from "../src/capsule/node.mjs";
import {watchDeploymentVerdict} from "./lib/candidate-watch-verdict.mjs";

const [revision,first,second,output,...extra]=process.argv.slice(2);
assert.ok(revision&&first&&second&&output&&!extra.length,"Usage: check-candidate-watch-deployment REVISION FIRST_BUILD SECOND_BUILD NEW_REPORT");
assert.match(revision,/^[0-9a-f]{40}$/u);
const dirs=await Promise.all([first,second].map(dir=>realpath(dir)));
assert.notEqual(dirs[0],dirs[1],"Two distinct clean build roots required");
for(const k of ["canonical-ordinary","canonical-reviewed","pollable-ordinary","pollable-reviewed"])
{
	const [a,b]=await Promise.all(dirs.map(dir=>stat(join(dir,k,"archives/watch-1.0.0-wit-wasi.tar.gz"),{bigint: true})));
	assert.ok(a.isFile()&&b.isFile()&&(a.dev!==b.dev||a.ino!==b.ino),"Both builds use the same archive: "+k);
}
const out=resolve(output),root=out+".reports",reports=[];
await assert.rejects(lstat(out),{code: "ENOENT"});
await mkdir(root,{mode: 0o700});
const runner=fileURLToPath(new URL("./run-candidate-wit-cursors.mjs",import.meta.url));
for(const [i,dir] of dirs.entries())
{
	const file=join(root,["first.json","second.json"][i]);
	const result=spawnSync(process.execPath,[runner,"--installed",revision,dir,file],{stdio: "inherit",timeout: 10*60*1000});
	assert.ifError(result.error);assert.equal(result.signal,null);
	assert.ok([0,2].includes(result.status),"Invalid or unverified Watch build "+(i+1));
	const r=JSON.parse(await readFile(file));
	assert.equal(result.status,Object.values(r.rows).every(row=>row.checks.relocated)?0:2);
	reports.push(r);
}
const verdict=watchDeploymentVerdict(revision,reports);
await writeFile(out,canonicalJson(verdict),{flag: "wx"});
console.log("Two-build Watch deployment: "+verdict.status+"; independent observations identical: "+verdict.identical);
if(verdict.status!=="passed")process.exitCode=2;

/** @file Restore all four exact ownership packages by name and launch the unmodified C# clients after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchManagedOwnedOrigin,managedOwnedVerifier,repairedManagedOwnedVerifier,managedOwnedRoutes} from "./lib/candidate-managed-owned-origin.mjs";
import {installedOwnedCaller} from "./lib/candidate-owned-installed-shapes.mjs";
import {managedOwnerRoots} from "./lib/repaired-managed-owner-builds.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {checkOwnedNugetInstalls} from "./lib/repaired-managed-owned-nuget-installs.mjs";

const [mode,where,parent,dest,...extra]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--controls")&&where&&parent&&dest&&!extra.length);
const cwd=resolve(where),read=p=>execFileSync("git",["show","HEAD:"+p],{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
const raw=await readFile(parent),r=JSON.parse(raw),hash=v=>sha256(canonicalJson(v));
const candidate=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":"226b7fe8db2bfef130b0587bcfabd9b218e1f759";
const ids=repair?{run: 49016462448,job: 150767670913}:{run: 48206874662,job: 147972868342};
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),candidate);
assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd,encoding: "utf8"}),"");
assert.equal(raw.toString(),canonicalJson(r));
if(!repair)assert.equal(sha256(raw),"2c36a5d8b3663d0593bd8b08180c2cc19da10c5ac201f6243cbba174fb54a69a");
assert.deepEqual([r.scope,r.group,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],
	[repair?"repaired-managed-owned-checked-records":"managed-owned-checked-records","dotnet",candidate,repair?repairedManagedOwnedVerifier:managedOwnedVerifier,ids.run,ids.job,1]);
const origin=fetchManagedOwnedOrigin("dotnet",ids,repair);
assert.deepEqual([r.log,r.comparison,r.builds],[origin.log,origin.comparison,origin.builds]);
assert.deepEqual(r.builds,[hash(r.routes),hash(r.routes)]);
if(repair)
{assert.deepEqual(r.captures.map(hash),origin.captures);managedOwnerRoots("dotnet",[r.routes,r.routes],r.captures);}
assert.deepEqual(r.routes.map(v=>v.route),managedOwnedRoutes);
assert.deepEqual(r.sites.rows.map(v=>v.route),managedOwnedRoutes);
const installs=[];
for(const [i,row] of r.routes.entries())
{
	const {route}=row,full=route.endsWith("-full"),site=r.sites.rows[i],a=origin.uploads[route];
	assert.deepEqual(r.hosted.uploads[route],{id: a.id,bytes: a.size_in_bytes,digest: a.digest});
	const caller=read("tests/fixtures/structured-types/owned-checked-record-"+(full?"":"result-only-")+"dotnet.cs");
	assert.deepEqual(installedOwnedCaller("dotnet",full,read),site.caller);assert.equal(sha256(caller),site.caller.installed);
	console.log(route+": restore isolated named NuGet package from upload "+a.id);
	const trace=await withBoundedCandidateArchive(a,null,96,async root=>{
		const {receipt,result}=await (await load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
		assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,receipt.packages],[row.receipt,row.tree,row.packages]);
		assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
		const name="LeanBridge.OwnedCheckedRecords"+(full?"":".ResultOnly");
		assert.deepEqual([pkg.name,pkg.target,pkg.version,pkg.runtimeIdentity,pkg.runtimeDelivery,pkg.requires],
			[name,"nuget","1.0.0",site.runtime,"embedded",[]]);
		assert.deepEqual(pkg.artifacts,[{path: "archives/"+name+".1.0.0.nupkg",bytes: site.archiveBytes,sha256: site.archive}]);
		return runNamedNullNuget({load,file: join(root,pkg.artifacts[0].path),archive: site.archive,caller,command: process.env.LEAN_BRIDGE_DOTNET},full?"owned-full":"owned-result-only");
	});
	assert.deepEqual([trace.archive,trace.api,trace.caller],[site.archive,site.api.interface,site.caller.installed]);
	assert.deepEqual([trace.first,trace.relocated],Array(2).fill("owned-checked-record-"+(full?"":"result-only-")+"dotnet:"+site.checks+"\n"));
	installs.push({route,receipt: row.receipt,upload: a.id,trace});
}
const data={scope: repair?"repaired-stock-owned-nuget":"historical-stock-owned-nuget",candidate,parent: sha256(raw),installs};
checkOwnedNugetInstalls(raw,data,repair);
await writeFile(dest,canonicalJson(data),{flag: "wx"});console.log("Verified four independent .NET installs: "+hash(data));

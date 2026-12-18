/** @file Restore all four exact ownership packages by name and launch the unmodified C# clients after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedOwnedInstallParent} from "./lib/managed-owned-install-parent.mjs";
import {installedOwnedCaller} from "./lib/candidate-owned-installed-shapes.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {checkOwnedNugetInstalls} from "./lib/repaired-managed-owned-nuget-installs.mjs";

const [mode,where,parent,dest,...extra]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--controls")&&where&&parent&&dest&&!extra.length);
const cwd=resolve(where),read=p=>execFileSync("git",["show","HEAD:"+p],{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
const raw=await readFile(parent),r=JSON.parse(raw),hash=v=>sha256(canonicalJson(v));
const {candidate,origin}=managedOwnedInstallParent("dotnet",cwd,raw,repair);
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

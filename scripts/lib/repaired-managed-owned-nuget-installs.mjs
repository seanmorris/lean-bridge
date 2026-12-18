/** @file Check that the real stock NuGet deployments exercised exactly the four authenticated ownership variants. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedOwnedRoutes} from "./candidate-managed-owned-origin.mjs";

const hash=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Validate named dependency resolution, complete deployed native assets, and public before/after results.
 *
 * @param parent - Authenticated completed producer receipt.
 * @param c - Independent downstream receipt for the same release.
 * @param repair - Select the required release, never interchangeable with an earlier package control.
 */
export function checkOwnedNugetInstalls(parent,c,repair)
{
	const p=JSON.parse(parent);assert.equal(parent.toString(),canonicalJson(p));
	if(!repair)assert.equal(sha256(parent),"2c36a5d8b3663d0593bd8b08180c2cc19da10c5ac201f6243cbba174fb54a69a");
	const product=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":"226b7fe8db2bfef130b0587bcfabd9b218e1f759";
	assert.deepEqual([p.candidate,p.group,c.candidate,c.scope,c.parent],[product,"dotnet",product,(repair?"repaired":"historical")+"-stock-owned-nuget",sha256(parent)]);
	assert.deepEqual(c.installs.map(v=>v.route),managedOwnedRoutes);assert.deepEqual(p.sites.rows.map(v=>v.route),managedOwnedRoutes);
	for(const [i,{route,trace: t,receipt,upload}] of c.installs.entries())
	{
		const site=p.sites.rows[i],row=p.routes[i],full=route.endsWith("-full"),name="LeanBridge.OwnedCheckedRecords"+(full?"":".ResultOnly");
		assert.deepEqual([row.route,receipt,upload,t.archive,t.runtime,t.api,t.caller],[route,site.receipt,p.hosted.uploads[route].id,site.archive,site.runtime,site.api.interface,site.caller.installed]);
		const [pkg]=row.packages;assert.deepEqual([pkg.name,pkg.version,pkg.runtimeDelivery,pkg.requires,pkg.artifacts],[name,"1.0.0","embedded",[],[{path: "archives/"+name+".1.0.0.nupkg",bytes: site.archiveBytes,sha256: t.archive}]]);
		const lib="lib/net8.0/LeanBridge.OwnedCheckedRecords.dll";
		assert.match(t.resolved.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
		assert.deepEqual(t.resolved,{requested: {[name]: "[1.0.0, 1.0.0]"},resolved: name+"/1.0.0",archiveSha512: t.resolved.archiveSha512,compile: lib,runtime: lib,feed: "prepared-only"});
		assert.deepEqual(t.sdk,{allowPrerelease: false,rollForward: "disable",version: "8.0.424"});assert.equal(t.version,"8.0.30");
		hash(t.host);assert.match(t.image,/^sha256:[0-9a-f]{64}$/u);for(const v of [t.deployed,t.receipt,t.files])hash(v);
		const prefix="runtimes/linux-x64/native/",names=Object.keys(t.native).sort();
		assert.equal(names.length,5);assert.match(names[0],/^runtimes\/linux-x64\/native\/libcomponent_[0-9a-f]{20}\.so$/u);
		assert.deepEqual(names.slice(1),["libgmp-lean-bridge.so.10","liblean_bridge_native.so","libleanshared.so","libowned_checked_records_dotnet.so"].map(n=>prefix+n));
		for(const {bytes,sha256: sum} of Object.values(t.native))
		{assert.ok(Number.isSafeInteger(bytes)&&bytes>0);hash(sum);}
		const output="owned-checked-record-"+(full?"":"result-only-")+"dotnet:"+(full?190:4)+"\n";assert.deepEqual([t.first,t.relocated],[output,output]);
	}
}

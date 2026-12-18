/** @file Restore the selected Composer package in isolation and run each original owned-record caller after moving it. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedOwnedInstallParent} from "./lib/managed-owned-install-parent.mjs";
import {installedOwnedCaller} from "./lib/candidate-owned-installed-shapes.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
import {checkOwnedComposerInstalls} from "./lib/repaired-managed-owned-composer-installs.mjs";
const [mode,where,parent,dest,...other]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--controls")&&where&&parent&&dest&&!other.length);
const cwd=resolve(where),read=p=>execFileSync("git",["show","HEAD:"+p],{cwd}),raw=await readFile(parent);
const {candidate,origin}=managedOwnedInstallParent("php",cwd,raw,repair),r=JSON.parse(raw),installs=[];
const {readVerifiedPackageSetReceipt}=await import(pathToFileURL(join(cwd,"src/release/package-set-receipt.mjs")));
const image=process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE;assert.match(image,/^sha256:[0-9a-f]{64}$/u);
for(const [i,row] of r.routes.entries())
{
	const {route}=row,full=route.endsWith("-full"),site=r.sites.rows[i],a=origin.uploads[route];
	const weak=read("tests/fixtures/structured-types/owned-checked-record-"+(full?"":"result-only-")+"php.php").toString();
	assert.deepEqual(installedOwnedCaller("php",full,read),site.caller);assert.equal(sha256(weak),site.caller.installed);
	assert.equal(weak.split("declare(strict_types=0);").length,2);
	const strict=weak.replace("declare(strict_types=0);","declare(strict_types=1);"),sources={weak: sha256(weak),strict: sha256(strict)};
	console.log(route+": stock Composer install from exact ownership upload "+a.id);
	const trace=await withBoundedCandidateArchive(a,null,96,async root=>{
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
		assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,receipt.packages],[row.receipt,row.tree,row.packages]);
		const name="leanbridge/owned-checked-records"+(full?"":"-result-only");assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
		assert.deepEqual([pkg.name,pkg.target,pkg.version,pkg.runtimeIdentity,pkg.runtimeDelivery,pkg.requires],[name,"php-native","1.0.0",site.runtime,"embedded",[]]);
		const [archive]=pkg.artifacts;assert.deepEqual(pkg.artifacts,[{path: "archives/"+name.replace("/","-")+"-1.0.0-linux-x86_64.zip",bytes: site.archiveBytes,sha256: site.archive}]);
		const file=join(root,archive.path),member=p=>execFileSync("unzip",["-p",file,p],{maxBuffer: 12<<20});
		const bytes=member("lean-bridge/package-receipt.json"),inner=JSON.parse(bytes);
		assert.equal(bytes.toString(),canonicalJson(inner));
		assert.deepEqual([inner.kind,inner.schemaVersion,inner.name,inner.version,inner.runtimeIdentity,inner.glibcMinimumVersion],
			["lean-bridge-owned-php-package",1,name,"1.0.0",site.runtime,"2.38"]);
		const native=JSON.parse(member("lean-bridge/component/native-component.json")),api=sha256(member("src/Api.php"));
		assert.match(native.library,/^libcomponent_[0-9a-f]{20}\.so$/u);assert.equal(api,site.api.interface);
		const libs=Object.fromEntries(Object.entries(inner.files).filter(([p])=>p.startsWith("native/linux-x64/")));
		const path="native/linux-x64/"+native.library;assert.ok(Object.hasOwn(libs,path));const component=sha256(member(path));assert.equal(component,libs[path].sha256);
		const calls=await reinstallComposer({archive,facts: {inner: sha256(bytes),api,component,sources}},file,{callers: {weak,strict}},{version: "8.3.6",packageReceipt: pkg},full?"owned-full":"owned-result-only");
		return {image,archive: site.archive,inner: sha256(bytes),runtime: site.runtime,native: libs,api,component,sources,calls};
	});
	installs.push({route,receipt: row.receipt,upload: a.id,trace});
}
const data={scope: (repair?"repaired":"historical")+"-stock-owned-composer",candidate,parent: sha256(raw),installs};
checkOwnedComposerInstalls(raw,data,repair);
await writeFile(dest,canonicalJson(data),{flag: "wx"});console.log("Verified four independent Composer clients: "+sha256(canonicalJson(data)));

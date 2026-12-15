/** @file Resolve only the selected Java/Kotlin ownership component and execute the unchanged programs on both deployment paths. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedOwnedInstallParent} from "./lib/managed-owned-install-parent.mjs";
import {mavenOwnedCaller,readMavenOwnedApi} from "./lib/candidate-owned-maven-api.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {checkOwnedMavenInstalls,compileOwnedMavenClient} from "./lib/repaired-owned-maven-installs.mjs";

const [mode,checkout,parent,dest,...extra]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--controls")&&checkout&&parent&&dest&&!extra.length);
const cwd=resolve(checkout),read=p=>execFileSync("git",["show","HEAD:"+p],{cwd}),raw=await readFile(parent),r=JSON.parse(raw);
const {candidate,origin}=managedOwnedInstallParent("jvm",cwd,raw,repair),installs=[];
await withRepairedMavenInstaller(async install=>{
	for(const [i,row] of r.routes.entries())
{
		const {route}=row,full=route.endsWith("-full"),slug="owned-checked-records"+(full?"":"-result-only"),site=r.sites.rows[i],a=origin.uploads[route];
		console.log(route+": resolve exact Maven coordinate in separate Java and Kotlin applications, upload "+a.id);
		const clients=await withBoundedCandidateArchive(a,null,160,async root=>{
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
			assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,receipt.packages],[row.receipt,row.tree,row.packages]);
			assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;assert.deepEqual(pkg.artifacts,site.archives);
			assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.role,pkg.runtimeIdentity,pkg.runtimeDelivery,pkg.requires],["org.leanbridge:"+slug,"1.0.0","maven","component",site.runtime,"embedded",[]]);
			const [jar,pom]=pkg.artifacts;assert.deepEqual([jar.path,pom.path],["jar","pom"].map(ext=>"archives/"+slug+"-1.0.0."+ext));
			const expected={archiveSha256: jar.sha256,pomSha256: pom.sha256,resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
			const callers={};
			for(const profile of ["java","kotlin"])
{
				const client=site.clients[profile],suffix=profile==="java"?"java.java":"kotlin.kt",code=read("tests/fixtures/structured-types/owned-checked-record-"+(full?"":"result-only-")+suffix);
				assert.equal(sha256(code),client.caller);assert.equal(mavenOwnedCaller(profile,full,read),client.caller);
				assert.deepEqual(readMavenOwnedApi(join(root,jar.path),profile,full),client.api);
				callers[profile]=await install(slug,root,expected,v=>compileOwnedMavenClient(v,profile,code,full,client.checks));
}
			return callers;
		});
		installs.push({route,receipt: row.receipt,upload: a.id,clients});
}
});
const data={scope: (repair?"repaired":"historical")+"-stock-owned-maven",candidate,parent: sha256(raw),installs};checkOwnedMavenInstalls(raw,data,repair);
const bytes=canonicalJson(data);await writeFile(dest,bytes,{flag: "wx"});console.log("Verified eight independent Maven consumers: "+sha256(bytes));

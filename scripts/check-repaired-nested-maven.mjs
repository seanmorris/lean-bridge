/** @file Verify the Maven artifacts for the repaired nested record selections. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {historicalNestedMaven,nestedMavenControl,readNestedMavenControl} from "./lib/nested-maven-controls.mjs";
import {jvmNestedWitness} from "./lib/candidate-jvm-nested-replay.mjs";
import {checkNestedMavenPair} from "./lib/repaired-nested-maven-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [route,mode,root,...extra]=process.argv.slice(2);assert.ok(root&&!extra.length);
const ref=await historicalNestedMaven(route,mode),baseline=await nestedMavenControl(route,mode),read=p=>readFile(join(root,p));
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const tap=await read("run.tap"),vb=await read("verification.json"),v=JSON.parse(vb);assert.equal(vb.toString(),canonicalJson(v));
assert.deepEqual([v.producerCommit,v.route,v.mode,v.archiveSha256],[workshopPackageProduct,route,mode,ref.build.archives["archives/nestedcheckedrecords-1.0.0.jar"]]);
for(const [k,n] of Object.entries(ref.counts))assert.equal(v[k],n);
const row=await readNestedMavenControl(root,{...ref,candidate: workshopPackageProduct,report: v.reportSha256});
const dir=join(root,"records",route,mode),jar=join(dir,"handoff/archives/nestedcheckedrecords-1.0.0.jar");
const model=JSON.parse(await readFile(join(dir,"build-0/model.json")));
for(const host of ["java","kotlin"])
{
	const cls="org.leanbridge.nestedcheckedrecords."+(host==="java"?"":"kotlin.")+"Packet";
	const api=execFileSync(join(dirname(process.env.LEAN_BRIDGE_JAVA),"javap"),["-public","-classpath",jar,cls],{encoding: "utf8"});
	const code=await readFile(join(dir,"consumer."+(host==="java"?"java":"kt")),"utf8");
	assert.deepEqual([sha256(api),jvmNestedWitness(model.bindingIr,host,mode,api,code)],[row.clients[host].api,row.clients[host].positions]);
}
const captures=await Promise.all(["first","second"].map(async p=>JSON.parse(await read("captures/"+p+".json"))));
checkNestedMavenPair(captures,row,baseline);
const receipt={
	scope: "repaired-nested-maven-build-and-callers"
	, product: workshopPackageProduct
	, verifier
	, route
	, mode
	, baseline: baseline.reference
	, author: row.author
	, build: row.build
	, clients: row.clients
	, runtime: row.runtime
	, captures
	, report: row.report
	, verification: sha256(vb)
	, tap: sha256(tap)};
const b=canonicalJson(receipt);await writeFile(join(root,"repair-comparison.json"),b,{flag: "wx"});console.log("Verified repaired nested Maven",route,mode,sha256(b));

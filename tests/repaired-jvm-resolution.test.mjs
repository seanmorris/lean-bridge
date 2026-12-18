/** @file Exercise the Maven handoff checker separately from candidate coverage. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {jvmConsumerPom,mavenSettings} from "./helpers/type-corpus-jvm-tools.mjs";
import {callbackJvmLibraries} from "../scripts/lib/candidate-callback-maven-mirror.mjs";
import {jvmFixtures} from "../scripts/lib/candidate-jvm-corpus.mjs";
import {lockedMavenRecord,readMavenLock,mavenFeedSha} from "../scripts/lib/candidate-jvm-maven-prerequisites.mjs";
import {checkJvmHostedResolution,checkRepairedMavenResolution,loggedSharedArchives,withRepairedMavenInstaller} from "../scripts/lib/repaired-jvm-resolution.mjs";
import {jvmCorpusClaims,repairedJvmCorpusLane,verifiedRepairedJvmCases} from "../scripts/lib/successor-jvm-corpus.mjs";

const libs=Object.entries(callbackJvmLibraries).map(([mavenPath,h])=>({mavenPath,sha256: h}));
test("Maven replay accepts exactly one authenticated feed and manifest per suite",()=>{
	const files=Object.keys(jvmFixtures),hashes=Object.fromEntries(files.map(f=>[f,sha256(f)]));
	const lines=["Verified third-party Maven feed: "+mavenFeedSha+" (460 files, no project packages)",...files.map(f=>f+" second shared original archives "+hashes[f])];
	assert.deepEqual(loggedSharedArchives(lines),hashes);
	for(const bad of [lines.slice(1),lines.slice(0,-1),[...lines,lines[2]],[...lines.slice(0,-1),lines.at(-1)+"x"]])assert.throws(()=>loggedSharedArchives(bad));
});
test("both routes must use the component-only POM and the two original deployed libraries",async()=>{
	const pkg={name: "org.leanbridge:structured",version: "1.0.0",role: "component",runtimeDelivery: "embedded",requires: []};
	const jar={bytes: 14,sha256: sha256("original jar")},pom={sha256: sha256("original pom")},record=lockedMavenRecord(await readMavenLock());
	const jvm={
		dependencies: record
		, resolvedDependencies: libs
		, projectSourceSha256: sha256(jvmConsumerPom(pkg))
		, settingsSha256: sha256(mavenSettings)
		, archiveSha256: jar.sha256
		, pomSha256: pom.sha256
		, deployment: {"package.jar": jar,...Object.fromEntries(libs.map(({mavenPath: p})=>["dependencies/"+basename(p),record.files[p]]))}
	};
	const check=v=>checkJvmHostedResolution("structured-callables",v,pkg,jar,pom);
	check(jvm);
	for(const mutate of [v=>v.resolvedDependencies.pop(),v=>{v.deployment["dependencies/extra.jar"]=jar;},v=>{v.deployment["package.jar"].bytes++;},v=>{v.projectSourceSha256=pom.sha256;},v=>{v.dependencies.sha256=jar.sha256;}])
{
		const bad=structuredClone(jvm);mutate(bad);assert.throws(()=>check(bad));
}
});
test("the earlier release's 432 positions remain bound to its original producer",async()=>{
	const path="docs/evidence/successor-c601940/jvm-corpus-hosted.json";
	const raw=await readFile(new URL("../"+path,import.meta.url)).catch(e=>{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+path]);});
	assert.equal(sha256(raw),"5e24a4b577e366b43c10d340f6e1ac4d85b653fd56222a2b69e8121b37a655df");
	const earlier=JSON.parse(raw);assert.deepEqual(jvmCorpusClaims(earlier),earlier.positions);assert.equal(earlier.positions.length,432);
	assert.throws(()=>jvmCorpusClaims({...earlier,scope: "repaired-jvm-installed-corpus"}));
});
test("only the six independently restored Maven releases qualify the repaired Java and Kotlin positions",async()=>{
	const read=dir=>readFile(new URL("../docs/evidence/"+dir+"/jvm-corpus-hosted.json",import.meta.url));
	const [earlier,raw]=await Promise.all([read("successor-c601940"),read("package-repair-f3376a0")]),r=JSON.parse(raw);
	const ids=verifiedRepairedJvmCases(earlier,raw);
	for(const profile of ["java","kotlin"])assert.equal(ids.filter(k=>k.startsWith(profile+"/")).length,216);
	assert.throws(()=>verifiedRepairedJvmCases(raw,earlier));assert.throws(()=>verifiedRepairedJvmCases(raw,raw));
	assert.ok(r.earlierDeliveries.rows.length===6&&r.earlierDeliveries.rows.every(row=>row.identicalPackageBytes&&!row.changed.length));
	for(const mutate of [v=>{v.installs.callables["reviewed-ir"].paths.pop();},v=>{delete v.sharedArchives.compounds;},v=>{v.hosted.job--; }])
	{
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>jvmCorpusClaims(bad,repairedJvmCorpusLane));
	}
});
test("stock offline Maven resolves a control component and rejects an incorrect transitive digest",{skip: !process.env.LEAN_BRIDGE_REPAIR_MAVEN_CONTROL},async t=>{
	const root=await mkdtemp(join(tmpdir(),"maven-control-"));t.after(()=>rm(root,{recursive: true}));
	const archives=join(root,"archives");await mkdir(archives);
	const pom='<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion><groupId>org.leanbridge</groupId><artifactId>compounds</artifactId><version>1.0.0</version><dependencies><dependency><groupId>org.jetbrains.kotlin</groupId><artifactId>kotlin-stdlib</artifactId><version>2.2.0</version></dependency></dependencies></project>';
	await writeFile(join(archives,"compounds-1.0.0.pom"),pom);await writeFile(join(root,"control.txt"),"Installer rehearsal only. Not a candidate release.");
	const jar=join(archives,"compounds-1.0.0.jar");execFileSync("zip",["-q",jar,"control.txt"],{cwd: root});
	const original={pomSha256: sha256(pom),archiveSha256: sha256(await readFile(jar)),resolvedDependencies: libs};
	await withRepairedMavenInstaller(async install=>{
		const resolved=await install("compounds",root,original);
		assert.deepEqual(resolved.direct,["org.leanbridge:compounds:1.0.0"]);
		for(const mutate of [r=>r.direct.push("org.jetbrains.kotlin:kotlin-stdlib:2.2.0"),r=>r.paths.pop(),r=>{r.installedPom=original.archiveSha256;}])
{
			const bad=structuredClone(resolved);mutate(bad);assert.throws(()=>checkRepairedMavenResolution("compounds",bad,original.archiveSha256,original.pomSha256));
}
		const bad=structuredClone(original);bad.resolvedDependencies[0].sha256=original.archiveSha256;
		await assert.rejects(install("compounds",root,bad),e=>e.code==="ERR_ASSERTION");
	});
});

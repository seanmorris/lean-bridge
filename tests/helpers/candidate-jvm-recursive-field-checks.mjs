/** @file Fast shape controls; optional compiler check uses generated public sources, not installed release evidence. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {recursiveReviewedIr} from "./recursive-fixture.mjs";
import {generateCopiedJvmGraphPackage} from "../../src/backends/jvm/copied-graph-package.mjs";
import {recursiveFieldSites} from "../../scripts/lib/candidate-portable-recursive-field.mjs";
import {checkFieldCompiler,fieldClients,fieldInputs,fieldProfiles,fieldRejection} from "../../scripts/lib/candidate-jvm-recursive-field.mjs";
import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
import {checkMovedFieldObservation} from "../../scripts/lib/repaired-jvm-recursive-field-move.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fieldBuildOrder} from "../../scripts/lib/candidate-jvm-recursive-field-archive.mjs";
test("the field archive requires all four distinct terminal build markers in order",()=>{
	const lines=[],routes=["ordinary-source","reviewed-ir"];
	for(const [i,r] of routes.entries())for(const p of ["first","second"])
{
		lines.push(r+"/"+p+": build Recursive and exercise Envelope.tree in Java and Kotlin",r+"/"+p+" installed Envelope.tree "+String(i).repeat(64));
}
	lines.push("Verified Maven recursive field groups: "+"f".repeat(64));assert.equal(fieldBuildOrder(lines).comparison,"f".repeat(64));
	for(const change of [a=>a.splice(2,2),a=>a.push(a[3]),a=>{[a[0],a[1]]=[a[1],a[0]];},a=>{a[1]=a[1].replace("installed Envelope.tree","verified");}])
{
		const bad=[...lines];change(bad);assert.throws(()=>fieldBuildOrder(bad));
}
});
test("a copied recursive-field report cannot stand in for the second deployment",()=>{
	const results=[{id: "envelope/depth-0"},{id: "envelope/depth-12"},{id: "envelope/cycle",recovered: true}];
	const old={profile: "java",apiLocation: "/first/package.jar",results: [...results,{status: "rejected-at-compile-time"}]};
	const moved={...old,results,apiLocation: "/moved/package.jar"};
	checkMovedFieldObservation(old,moved,"/moved");
	for(const bad of [old,{...moved,profile: "kotlin"},{...moved,results: results.slice(0,2)},{...moved,results: [...results.slice(0,2),{...results[2],recovered: false}]}])
{
		assert.throws(()=>checkMovedFieldObservation(old,bad,"/moved"));
}
});
test("Maven recursive field identifies the named record member, not just a tree parameter",()=>{
	const ir=recursiveReviewedIr();assert.deepEqual(recursiveFieldSites(ir),[{shape: "recursive",member: "tree",position: "field",record: "lean:Recursive.Envelope",declaration: "lean:Recursive.envelope"}]);
	const field=ir.types.find(t=>t.id==="lean:Recursive.Envelope").fields.find(f=>f.name==="tree");field.type={kind: "primitive",name: "string"};
	assert.throws(()=>recursiveFieldSites(ir));
});
test("resolving the wrong POM, reusing a compiler root, or using an unreviewed tree is not repaired field evidence",()=>{
	const config={modules: ["Recursive"]},pkg={runtimeIdentity: "1".repeat(64),artifacts: [{path: "archives/recursive-1.0.0.jar",sha256: "2".repeat(64),bytes: 123},{path: "archives/recursive-1.0.0.pom",sha256: "3".repeat(64),bytes: 456}]};
	const facts={route: "reviewed-ir",pass: "first",tree: fieldInputs.trees[1],model: "4".repeat(64),binding: "5".repeat(64),receipt: "6".repeat(64),pkg,config};
	const {route,pass,tree,model,binding,receipt}=facts;
	const record={
		product: workshopPackageProduct
		, route
		, pass
		, tree
		, model
		, binding
		, receipt
		, author: "7".repeat(64)
		, output: "8".repeat(64)
		, cache: {policy: "off",directory: null}
		, targets: ["maven"]
		, runtime: pkg.runtimeIdentity
		, archives: {maven: pkg.artifacts}
		, review: fieldInputs.review
		, config: sha256(canonicalJson(config))};
	const roots=new Set();checkFieldCompiler(record,{...facts,roots});assert.equal(roots.size,2);assert.throws(()=>checkFieldCompiler(record,{...facts,roots}),/reused/u);
	for(const mutate of [r=>{r.archives.maven.pop();},r=>{r.archives.maven[1].sha256=r.archives.maven[0].sha256;},r=>{r.review=null;},r=>{r.cache.policy="read";}])
{
		const copy=structuredClone(record);mutate(copy);assert.throws(()=>checkFieldCompiler(copy,{...facts,roots: new Set()}));
}
});
test("Java and Kotlin witnesses compile and reject the wrong type at the Envelope constructor",{skip: !process.env.LEAN_BRIDGE_FIELD_CHECK_JDK},async()=>{
	const sdk=process.env.LEAN_BRIDGE_KOTLIN_HOME,jdk=process.env.LEAN_BRIDGE_FIELD_CHECK_JDK,root=await mkdtemp(join(tmpdir(),"field-facades-"));
	try
{
		const clients=await fieldClients(),sources=generateCopiedJvmGraphPackage(recursiveReviewedIr()),files={...Object.fromEntries(Object.entries(sources).filter(([k])=>/\.(java|kt)$/u.test(k))),
			"Consumer.kt": clients.kotlin
			, "Consumer.java": clients.java
			, "Wire.java": await readFile(new URL("../fixtures/type-corpus/consumers/Wire.java",import.meta.url))};
		for(const [n,b] of Object.entries(files))
{await mkdir(join(root,dirname(n)),{recursive: true});await writeFile(join(root,n),b,{flag: "wx"});}
		await mkdir(join(root,"classes"));const names=Object.keys(files),cp="classes:"+join(sdk,"lib/kotlin-stdlib.jar"),opts={cwd: root,encoding: "utf8",timeout: 90000};
		const java=join(jdk,"bin/java"),javac=join(jdk,"bin/javac"),kot=[
			"-XX:ActiveProcessorCount=1"
			, "-Xmx512m"
			, "-cp"
			, join(sdk,"lib/*")
			, "org.jetbrains.kotlin.cli.jvm.K2JVMCompiler"

			, "-kotlin-home"
			, sdk
			, "-jdk-home"
			, jdk
			, "-jvm-target"
			, "22"
			, "-no-stdlib"
			, "-no-reflect"
			, "-Xrender-internal-diagnostic-names"
			, "-Werror"
			, "-classpath"
			, cp
			, "-d"
			, "classes"];
		execFileSync(java,[...kot,...names],opts);
		const jc=["-J-XX:ActiveProcessorCount=1","--release","22","-proc:none","-cp",cp,"-d","classes"];execFileSync(javac,[...jc,...names.filter(n=>n.endsWith(".java"))],opts);
		for(const p of fieldProfiles)
{const invalid=fieldRejection(p),j=p==="java",n="Invalid."+(j?"java":"kt");await writeFile(join(root,n),invalid.source,{flag: "wx"});
			const r=spawnSync(j?javac:java,[...j?[...jc,"-XDrawDiagnostics"]:kot,n],opts);assert.equal(r.status,1,r.stderr);
			assert.ok(r.stderr.includes(invalid.expectation.diagnostic),r.stderr);}
}finally
{await rm(root,{recursive: true});}
});

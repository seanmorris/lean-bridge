/** Fast shape controls; optional compiler check uses generated public sources, not installed release evidence. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {recursiveReviewedIr} from "./recursive-fixture.mjs";
import {generateCopiedJvmGraphPackage} from "../../src/backends/jvm/copied-graph-package.mjs";
import {recursiveFieldSites} from "../../scripts/lib/candidate-portable-recursive-field.mjs";
import {fieldClients,fieldProfiles,fieldRejection} from "../../scripts/lib/candidate-jvm-recursive-field.mjs";
import {fieldBuildOrder} from "../../scripts/lib/candidate-jvm-recursive-field-archive.mjs";
test("the field archive requires all four distinct terminal build markers in order",()=>{
	const lines=[],routes=["ordinary-source","reviewed-ir"];
	for(const [i,r] of routes.entries())for(const p of ["first","second"]){
		lines.push(r+"/"+p+": build Recursive and exercise Envelope.tree in Java and Kotlin",r+"/"+p+" installed Envelope.tree "+String(i).repeat(64));
	}
	lines.push("Verified Maven recursive field groups: "+"f".repeat(64));assert.equal(fieldBuildOrder(lines).comparison,"f".repeat(64));
	for(const change of [a=>a.splice(2,2),a=>a.push(a[3]),a=>{[a[0],a[1]]=[a[1],a[0]];},a=>{a[1]=a[1].replace("installed Envelope.tree","verified");}]){
		const bad=[...lines];change(bad);assert.throws(()=>fieldBuildOrder(bad));
	}
});
test("Maven recursive field identifies the named record member, not just a tree parameter",()=>{
	const ir=recursiveReviewedIr();assert.deepEqual(recursiveFieldSites(ir),[{shape:"recursive",member:"tree",position:"field",record:"lean:Recursive.Envelope",declaration:"lean:Recursive.envelope"}]);
	const field=ir.types.find(t=>t.id==="lean:Recursive.Envelope").fields.find(f=>f.name==="tree");field.type={kind:"primitive",name:"string"};
	assert.throws(()=>recursiveFieldSites(ir));
});
test("Java and Kotlin witnesses compile and reject the wrong type at the Envelope constructor",{skip:!process.env.LEAN_BRIDGE_FIELD_CHECK_JDK},async()=>{
	const sdk=process.env.LEAN_BRIDGE_KOTLIN_HOME,jdk=process.env.LEAN_BRIDGE_FIELD_CHECK_JDK,root=await mkdtemp(join(tmpdir(),"field-facades-"));
	try{
		const clients=await fieldClients(),sources=generateCopiedJvmGraphPackage(recursiveReviewedIr()),files={...Object.fromEntries(Object.entries(sources).filter(([k])=>/\.(java|kt)$/u.test(k))),
			"Consumer.kt":clients.kotlin,"Consumer.java":clients.java,"Wire.java":await readFile(new URL("../fixtures/type-corpus/consumers/Wire.java",import.meta.url))};
		for(const [n,b] of Object.entries(files)){await mkdir(join(root,dirname(n)),{recursive:true});await writeFile(join(root,n),b,{flag:"wx"});}
		await mkdir(join(root,"classes"));const names=Object.keys(files),cp="classes:"+join(sdk,"lib/kotlin-stdlib.jar"),opts={cwd:root,encoding:"utf8",timeout:90000};
		const java=join(jdk,"bin/java"),javac=join(jdk,"bin/javac"),kot=["-XX:ActiveProcessorCount=1","-Xmx512m","-cp",join(sdk,"lib/*"),"org.jetbrains.kotlin.cli.jvm.K2JVMCompiler",
			"-kotlin-home",sdk,"-jdk-home",jdk,"-jvm-target","22","-no-stdlib","-no-reflect","-Xrender-internal-diagnostic-names","-Werror","-classpath",cp,"-d","classes"];
		execFileSync(java,[...kot,...names],opts);
		const jc=["-J-XX:ActiveProcessorCount=1","--release","22","-proc:none","-cp",cp,"-d","classes"];execFileSync(javac,[...jc,...names.filter(n=>n.endsWith(".java"))],opts);
		for(const p of fieldProfiles){const invalid=fieldRejection(p),j=p==="java",n="Invalid."+(j?"java":"kt");await writeFile(join(root,n),invalid.source,{flag:"wx"});
			const r=spawnSync(j?javac:java,[...j?[...jc,"-XDrawDiagnostics"]:kot,n],opts);assert.equal(r.status,1,r.stderr);
			assert.ok(r.stderr.includes(invalid.expectation.diagnostic),r.stderr);}
	}finally{await rm(root,{recursive:true});}
});

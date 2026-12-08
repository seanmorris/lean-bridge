/** @file Derive exactly which recursive positions the installed Java and Kotlin programs exercised. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const hosts=["java","kotlin"],assertionCount={java: 257978,kotlin: 177270},recursiveCount={java: 661,kotlin: 658};
const tree={kind: "named",id: "lean:Structured.Tree"};
const one=(values,predicate)=>{const matches=values.filter(predicate);assert.equal(matches.length,1);return matches[0];};

/**
 * Match the shipped type graph and the independent public call, not a similarly named declaration.
 *
 * @param ir - Shipped or independently reviewed binding IR.
 * @param profile - Downstream language.
 * @param source - Verbatim installed consumer source.
 */
export function jvmRecursivePositions(ir,profile,source)
{
	assert.ok(hosts.includes(profile));
	const def=id=>one(ir.types,t=>t.id===id),t=def(tree.id);
	assert.equal(t.kind,"variant");
	assert.deepEqual(t.cases.map(c=>[c.name,c.fields.map(f=>[f.name,f.type])]),[
		["leaf",[["value",{kind: "primitive",name: "nat"}]]]
		, ["branch",[["children",{kind: "apply",constructor: "array",arguments: [tree]}]]]
	]);
	const d=one(ir.declarations,v=>v.source.declaration==="Structured.callRecursive");
	assert.equal(d.id,"lean:Structured.callRecursive");assert.equal(d.parameters.length,2);
	assert.deepEqual(d.parameters[0].type,tree);assert.deepEqual(d.result.type,tree);
	const p=d.parameters[1];assert.equal(p.ownership,"borrow");assert.equal(p.type.kind,"named");
	const c=def(p.type.id);assert.equal(c.kind,"callback");assert.deepEqual(c.callable.parameters.map(a=>a.type),[tree]);assert.deepEqual(c.callable.result.type,tree);
	const markers=profile==="java"
		? ["Tree actual = Api.callRecursive(input, value ->","check(value.equals(input));","return replacement;","check(actual.equals(replacement));","Api.callRecursive(cyclic,","Api.callRecursive(tree(0), value -> cyclic)","Api.makeRecursive(tooDeep)","check(error == marker);"]
		: ["val actual = Api.callRecursive(input)","verify(it == input);","System.gc(); replacement","verify(actual == replacement)","Api.callRecursive(cyclic)","Api.callRecursive(tree(0)) { cyclic }","Api.makeRecursive(deep)","verify(error === marker)"];
	for(const m of markers) assert.ok(source.includes(m),"Absent "+profile+" witness: "+m);
	return ["parameter","result","callback-parameter","callback-result"];
}

/**
 * Bind the language-specific calls, refusals, installed dependencies and deployment to the bytes of one JAR.
 *
 * @param result - Original installed caller observations.
 * @param profile - Java or Kotlin.
 * @param original - Source, rejections and examples supplied by the pinned author fixture.
 * @param packed - Authenticated package manifest, archives and release signatures.
 */
export function checkRecursiveJvmCaller(result,profile,original,packed)
{
	assert.ok(hosts.includes(profile));const {jvm,observation: o}=result,{jar,pom,manifest: m,manifestSha,ir,review}=packed;
	const positions=jvmRecursivePositions(ir,profile,original.program);assert.deepEqual(jvmRecursivePositions(review,profile,original.program),positions);
	const java=profile==="java",artifact=(bytes,hash)=>({bytes,sha256: hash});
	for(const k of ["offline","emptyRepository","emptyUserHome","resolvedClasspathOnly","installedSourcesRemoved","compilerFreeExecution","runtimeOnlyExecution","normalExitCleanup","repeatExecution","localLibraries","publicApiOnly","runtimeOverridesDisabled","exactPublicSignatures","handoffRemovedBeforeExecution"]) assert.equal(jvm[k],true,k);
	assert.equal(o.profile,profile);assert.deepEqual(o.errors,[]);assert.equal(o.nativeRootCount,1);assert.match(o.apiLocation,/\/relocated\/package\.jar$/u);
	assert.deepEqual([jvm.archiveSha256,jvm.pomSha256,jvm.packageReceiptSha256,jvm.bindingIrSha256,jvm.compiledProjectionSha256],[jar.sha256,pom.sha256,manifestSha,m.bindingIrSha256,m.compiledProjectionSha256]);
	assert.deepEqual(jvm.deployment["package.jar"],artifact(jar.bytes,jar.sha256));
	assert.equal(jvm.declarationsSha256,m.files["META-INF/lean-bridge/jvm/src/main/java/org/leanbridge/structured/Api.java"].sha256);
	assert.equal(jvm.consumerSourceSha256,sha256(original.structured));assert.equal(jvm.signaturesSha256,sha256(canonicalJson(review.declarations)));
	assert.deepEqual(jvm.runtimeModules,["java.base@22.0.2"]);assert.equal(jvm.javacVersion,"javac 22.0.2");assert.match(jvm.javaVersion,/version "22\.0\.2"/u);
	if(!java) assert.match(jvm.kotlin.version,/kotlinc-jvm 2\.2\.0 /u);
	assert.ok(jvm.runtimeFiles["bin/java"]);assert.equal(jvm.runtimeFiles["bin/javac"],undefined);
	const paths=["org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar","org/jetbrains/annotations/13.0/annotations-13.0.jar"];
	assert.deepEqual(jvm.resolvedDependencies.map(d=>d.mavenPath),paths);
	for(const d of jvm.resolvedDependencies)
	{
		const f=jvm.dependencies.files[d.mavenPath];assert.equal(f.sha256,d.sha256);
		assert.deepEqual(jvm.deployment["dependencies/"+d.mavenPath.split("/").at(-1)],f);
	}
	const nativePrefix="META-INF/lean-bridge/native/linux-x64/",libs=Object.fromEntries(Object.entries(m.files).filter(([k])=>k.startsWith(nativePrefix)).map(([k,v])=>[k.slice(nativePrefix.length),v.sha256]));
	assert.equal(Object.keys(libs).length,4);assert.deepEqual(o.nativeLibraries,libs);assert.deepEqual(jvm.nativeLibraries,libs);
	const prefix="org/leanbridge/structured/"+(java?"":"kotlin/");
	const classes=Object.fromEntries(["Api","Tree","TreeLeaf","TreeBranch"].map(n=>[n,m.files[prefix+n+".class"].sha256]));
	const assertions=one(o.results,r=>r.id==="structured/assertions");assert.equal(assertions.status,"matched");assert.equal(Number(assertions.observed.integer),assertionCount[profile]);
	const refusals=o.results.filter(r=>r.status==="rejected-at-compile-time");assert.equal(refusals.length,java?23:27);
	assert.deepEqual(refusals.map(r=>[r.id,r.sourceSha256,r.diagnostics.map(d=>d.code)]),original.rejections.map(r=>[r.id,sha256(r.source),[r.expectation.diagnostic].flat()]));
	for(const r of refusals) for(const d of r.diagnostics)
	{assert.equal(d.file,"src/reject-"+r.id.split("/")[1]+(java?".java":".kt"));assert.ok(d.line>0 && d.column>0);}
	const examples=[["recursive-public-consumer",original.program,JSON.stringify({profile,recursiveChecks: recursiveCount[profile]})+"\n"],["recursive-documentation",original.guide,"42\n20\n42\n"]];
	assert.deepEqual(jvm.documentation,examples.map(([id,src,stdout])=>({id,sourceSha256: sha256(src),stdout,archiveSha256: jar.sha256,sourceFreeExecution: true,runtimeOnlyExecution: true,normalExitCleanup: true})));
	return {profile,positions,program: sha256(original.program),guide: sha256(original.guide),structured: jvm.consumerSourceSha256,classes,checks: assertionCount[profile],recursiveChecks: recursiveCount[profile],refusals: refusals.length,libs,dependencies: jvm.resolvedDependencies,compiler: jvm.compilerSha256,runtimeJava: jvm.runtimeFiles["bin/java"].sha256};
}

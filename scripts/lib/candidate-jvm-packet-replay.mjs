/** @file Bind the actual relocated executions to the class files and typed members in each downloaded JAR. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {corpusCandidate as candidate,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {checkJvmCorpusBuild} from "./candidate-jvm-corpus.mjs";
import {extendPacketClient,jvmPacketMembers} from "./candidate-jvm-container-fields.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkComponentOnlyMavenCaller} from "./successor-jvm-component-pom.mjs";

export const packetIds={run: 48290197146,job: 148255348498},packetVerifier="d75a52a449f34188d04a3417d187bb0bd9683d7c";
export const packetSuites=["aliases","variants"],packetPasses=["first","second"];
export const packetOrigin={
	groups: ["packet"]
	, verifier: packetVerifier
	, workflow: "candidate-jvm-packets.yml"
	, tag: "ci/vo1224-jvm-packets/"
	, title: "Installed Java and Kotlin alias, list and variant packet fields"
	, batches: Object.fromEntries(packetSuites.map(s=>[s,{start: "installed "+s+" callers",finish: "jvm-packet-"+s+" checked: "}]))
	, steps: ["Check out the verifier","Check out the immutable candidate","Install the pinned Lean, Java and Kotlin toolchains","Verify or reconstruct the pinned Maven feed once",...packetSuites.flatMap(s=>["Execute both clean "+s+" builds",...packetPasses.map(p=>"Retain "+s+" "+p+" original handoffs"),"Retain "+s+" comparison and diagnostics"])]
	, uploads: Object.fromEntries(packetSuites.flatMap(s=>[...packetPasses,"control"].map(p=>[s+"-"+p,["candidate-jvm-packet-"+s+"-"+p+"-",p==="control"?8:180]])))};

/**
 * Authenticate the frozen Packet project and client sources.
 *
 * @param cwd - Working directory of the source checkout.
 * @param fixture - Lean project under test.
 * @param product - Immutable product revision under test.
 */
export async function frozenPacketInputs(cwd,fixture,product=candidate)
{
	assert.ok([candidate,successorNpmProduct].includes(product));
	assert.ok(packetSuites.includes(fixture));const git=(...args)=>execFileSync("git",args,{cwd});
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const mod=n=>import(pathToFileURL(join(cwd,"tests/helpers",n+".mjs")));
	const alias=fixture==="aliases",short=alias?"Alias":"Variant",fn="jvm"+short;
	const helpers=await mod(alias?"jvm-alias-fixture":"jvm-variant-fixture"),meta=await mod("jvm-kotlin-metadata-fixture");
	const contract=await mod(alias?"native-alias-fixture":"c-variant-fixture"),prefix=alias?"nativeAlias":"cVariant";
	const hosts={};for(const host of ["java","kotlin"])
	{
		const source=extendPacketClient(fixture,host,helpers[fn+"Consumer"](host));
		hosts[host]={source: host==="java"?source:source.replace("fun main() {","fun main() {\n    checkKotlinMetadata()")
			, metadata: host==="java"?null:meta.jvmKotlinMetadataConsumer(fixture)
			, signatures: helpers[fn+"PublicChecks"](host)
			, rejections: helpers[fn+"Rejections"](host).map(r=>[r.id,sha256(r.source)])};
	}
	const test=sha256(git("show",product+":tests/jvm-"+fixture+".test.mjs"));
	const pom=product===successorNpmProduct?(await mod("type-corpus-jvm-tools")).jvmConsumerPom({name: "org.leanbridge:"+fixture,version: "1.0.0"}):null;
	return {test,hosts,reviewed: contract[prefix+"ReviewedIr"](),exports: (alias?contract.nativeAliasSignatures:contract.cVariantSignatures()).map(x=>x.name),pom};
}

/**
 * Identify the runtime files shipped with the JVM Packet application.
 *
 * @param jvm - JVM release metadata.
 * @param packageEntry - Selected package in the release receipt.
 */
export function packetRuntimeClosure(jvm,packageEntry)
{
	assert.deepEqual(jvm.deployment["package.jar"],packageEntry);
	const installed={},stdlib="org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar";
	for(const item of jvm.resolvedDependencies)
	{
		const path=item.mavenPath,key="dependencies/"+basename(path);assert.ok(!Object.hasOwn(installed,key));
		assert.match(path,/^([a-zA-Z0-9_.-]+\/)+[a-zA-Z0-9_.-]+\.jar$/u);
		assert.ok(!path.split("/").some(n=>n==="."||n===".."));assert.match(item.sha256,/^[0-9a-f]{64}$/u);
		const dep=jvm.dependencies.files[path];assert.ok(dep.bytes>0);assert.equal(dep.sha256,item.sha256);installed[key]=dep;
	}
	assert.ok(jvm.resolvedDependencies.some(d=>d.mavenPath===stdlib));
	assert.deepEqual(Object.fromEntries(Object.entries(jvm.deployment).filter(([k])=>k.startsWith("dependencies/"))),installed);
	for(const name of Object.keys(jvm.deployment))assert.ok(name==="package.jar"||Object.hasOwn(installed,name)||/^classes\/.+\.(?:class|kotlin_module)$/u.test(name),name);
	assert.ok(jvm.deployment["classes/"+(jvm.kotlin?"ConsumerKt":"Consumer")+".class"].bytes>0);
	assert.ok(jvm.runtimeFiles["bin/java"].bytes>0);assert.ok(!Object.keys(jvm.runtimeFiles).some(n=>/^bin\/(?:javac|kotlinc|jlink)$/u.test(n)));
	return installed;
}

/**
 * Reconstruct one Packet build from the original project inputs.
 *
 * @param root - Root directory for this isolated replay.
 * @param fixture - Lean project under test.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function replayPacketBuild(root,fixture,inputs)
{
	await assertTrialNames(root,["ordinary-source","reviewed-ir","test.sha256","run.tap","report.json"]);
	const rows=await checkJvmCorpusBuild(root,fixture),report=await readTrialJson(join(root,"report.json"));
	assert.equal(await readFile(join(root,"test.sha256"),"utf8"),inputs.test+"\n");
	const alias=fixture==="aliases",routes={};
	for(const row of rows)
	{
		const dir=join(root,row.path),review=row.path==="reviewed-ir";
		await assertTrialNames(dir,["handoff","model.json","lean-bridge.exports.json",...(review?["reviewed.binding-ir.json"]:[])]);
		const config={schemaVersion: 1,modules: alias?["Aliases"]:["Variants","Variants.Extra"],targets: {maven: {name: "org.leanbridge:"+fixture,version: "1.0.0"}},...(review?{}:{exports: inputs.exports})};
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(review)assert.deepEqual(await readTrialJson(join(dir,"reviewed.binding-ir.json")),inputs.reviewed);
		const jar=row.artifacts.find(a=>a.path.endsWith(".jar")),pom=row.artifacts.find(a=>a.path.endsWith(".pom"));
		const bytes=await readFile(join(dir,"handoff",jar.path)),pkg={bytes: bytes.length,sha256: sha256(bytes)};
		assert.deepEqual(pkg,{bytes: jar.bytes,sha256: jar.sha256});
		const zip=readClosedPackageZip(bytes),get=n=>{assert.ok(zip.has(n),n);return zip.get(n);};
		const base="META-INF/lean-bridge/",manifest=base+"package-receipt.json",raw=get(manifest),m=JSON.parse(raw);
		assert.equal(raw.toString(),canonicalJson(m));assert.deepEqual([...zip.keys()].sort(),[manifest,...Object.keys(m.files)].sort());
		for(const [n,v] of Object.entries(m.files))
		{const b=get(n);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)},n);}
		assert.deepEqual([m.kind,m.name,m.version,m.glibcMinimumVersion,m.runtimeIdentity,m.bindingIrSha256,m.namespace,m.kotlin],
			["lean-bridge-ordinary-maven-package","org.leanbridge:"+fixture,"1.0.0","2.38",row.runtime,row.bindingIr,"org.leanbridge."+fixture,{namespace: "org.leanbridge."+fixture+".kotlin",standardLibraryVersion: "2.2.0"}]);
		assert.deepEqual(get("META-INF/maven/org.leanbridge/"+fixture+"/pom.xml"),await readFile(join(dir,"handoff",pom.path)));
		const model=get(base+"component/model.json"),ir=JSON.parse(get(base+"component/binding-ir.json"));
		assert.deepEqual(model,await readFile(join(dir,"model.json")));assert.equal(sha256(model),row.model);
		assert.deepEqual(JSON.parse(model).bindingIr,ir);assert.deepEqual(m.sourceIdentity,JSON.parse(model).sourceIdentity);assert.equal(m.sourceIdentity.sourceTreeSha256,row.source);
		const callers={};for(const c of row.callers)
		{
			const host=c.profile,p=inputs.hosts[host],original=report.reports.filter(r=>r.profile===host&&r.path===row.path);assert.equal(original.length,1);
			const [r]=original,j=r.jvm;assert.equal(c.source,sha256(p.source));assert.equal(c.signatures,sha256(p.signatures));if(p.metadata)assert.equal(j.kotlinMetadataSourceSha256,sha256(p.metadata));
			assert.deepEqual(jvmPacketMembers(fixture,host,ir,p),c.fields);
			assert.deepEqual(r.observation.results.filter(x=>x.status==="rejected-at-compile-time").map(x=>[x.id,x.sourceSha256]),p.rejections);
			assert.equal(j.packageReceiptSha256,sha256(raw));
			if(alias)
			{for(const [n,d] of Object.entries(r.catalog.files))assert.equal(sha256(get(n==="README.md"?n:base+"jvm/"+n)),d);}
			else assert.deepEqual(r.installedFiles,m.files);
			const libs=Object.fromEntries(Object.entries(m.files).filter(([n])=>n.startsWith(base+"native/linux-x64/")).map(([n,d])=>[basename(n),d.sha256]));
			assert.ok(Object.keys(libs).length>=3);assert.deepEqual(j.nativeLibraries,libs);assert.deepEqual(r.observation.nativeLibraries,libs);
			assert.match(r.observation.apiLocation,/\/relocated\/package\.jar$/u);
			const closure=packetRuntimeClosure(j,pkg),classes={};
			if(inputs.pom)checkComponentOnlyMavenCaller(j,fixture,inputs.pom,closure);
			for(const n of alias?["Api","Packet"]:["Api","Packet","NestedPacket","SignalIdle","SignalData"])
			{
				const b=get("org/leanbridge/"+fixture+"/"+(host==="java"?"":"kotlin/")+n+".class");assert.equal(b.readUInt32BE(0),0xcafebabe);classes[n]=sha256(b);
			}
			callers[host]={
				fields: c.fields
				, classes
				, source: c.source
				, signatures: c.signatures
				, metadata: p.metadata?sha256(p.metadata):null
				, checks: r.checks
				, rejections: p.rejections.length
				, calls: r.calls??null
				, launches: j.runtimeExecutions.length
				, closure
				, modules: j.runtimeModules};
		}
		routes[row.path]={archive: jar.sha256,pom: pom.sha256,receipt: row.receipt,manifest: sha256(raw),model: row.model,binding: row.bindingIr,source: row.source,runtime: row.runtime,callers};
	}
	assert.notEqual(routes["ordinary-source"].receipt,routes["reviewed-ir"].receipt);
	return {rows,routes,original: {test: inputs.test,tap: sha256(await readFile(join(root,"run.tap"))),report: sha256(canonicalJson(report))}};
}

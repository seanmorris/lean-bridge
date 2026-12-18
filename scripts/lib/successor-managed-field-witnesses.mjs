/** @file Join observations on the original Maven, NuGet and Cargo packages; do not inherit coverage from the frozen candidate. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkJvmUnitLog,unitImage,unitRoutes} from "./candidate-jvm-unit.mjs";
import {checkDotnetUnitLog,dotnetUnitOutcome} from "./candidate-dotnet-unit.mjs";
import {payloadFields,payloadHosts} from "./candidate-structured-payload-fields.mjs";
import {jvmCorpusLane} from "./successor-jvm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash=x=>assert.match(x,/^[0-9a-f]{64}$/u);
const published=(r,parent,product=jvmCorpusLane.artifactProduct)=>{
	assert.equal(r.candidate,product);assert.equal(parent.product,r.candidate);
	assert.deepEqual([r.parent,r.upload,"sha256:"+r.zip],[sha256(canonicalJson(parent)),parent.hosted.upload??parent.hosted.id,parent.hosted.digest]);
};

/**
 * Verify both stages of each independent Unit caller and bind the component to both original builds.
 *
 * @param r - The retained source-free consumer receipt.
 * @param parent - Previously authenticated exact Maven or NuGet corpus receipt.
 * @param host - JVM for Java/Kotlin or dotnet for C#.
 * @param repair - Require the repaired release identity for both the parent and caller.
 */
export function managedUnitPositions(r,parent,host,repair=false)
{
	assert.ok(["jvm","dotnet"].includes(host));published(r,parent,repair?workshopPackageProduct:jvmCorpusLane.artifactProduct);
	assert.equal(r.scope,(repair?"repaired":"successor")+"-"+host+"-unit-callback-parameter");assert.deepEqual(r.routes.map(x=>x.route),unitRoutes);
	assert.deepEqual([r.distribution,r.image],[unitImage,"sha256:febc1a2eec1fdaad5db7e542ce1fefaee9656b6e3a177f0c703d616e77b86a62"]);
	const ids=[],jvm=host==="jvm",lines=jvm?[r.observation.libc,"x86_64",...r.observation.jre]:[];
	if(jvm)
	{
		assert.equal(r.observation.jre[0],r.tools.jdk);assert.match(r.tools.javac,/^javac 22\.0\.2$/u);
		assert.equal(r.observation.libc,"glibc 2.43");hash(r.tools.mavenBoot);hash(r.tools.kotlinCompiler);
		assert.deepEqual(r.caller,{"UnitCaller.java": "6058c67d12d2011d0cb794998f39afd3a96f5aab97647b0a4e8665c29be89fbf","UnitCaller.kt": "afa29120a4fa4229197cd694f7777883105a058d44b5ff4c15c354319011b9ae","run-jvm-resolved.sh": "ab604d4706189158162a1d1475d29a0cd37a47b95e68fc96be89d252c0608f2c"});
	}
	else
	{
		assert.deepEqual([r.tools.sdk,r.tools.fxr],["8.0.424","8.0.30"]);hash(r.tools.host);
		assert.deepEqual(r.caller,{"UnitCaller.cs": "aea30ce02cafe639990f27f486b47591940f680e7ae14ec1c6f494b04639eadb","UnitCaller.csproj": "46330fa4335c985e1e2b025c749c86d0b1bac98546da57c27233aeae88f18991","run-dotnet.sh": "6e81e8613831783653c5fe0635ecab7331f58509e8348cdb928e3f77e3f5ee12"});
	}
	for(const [i,row] of r.routes.entries())
	{
		const old=parent.results.callables[i];assert.equal(old.path,row.route);
		assert.deepEqual([row.archive,row.model,row.binding,row.receipt,row.runtime],[(jvm?old.artifacts[0]:old.archive).sha256,old.model,old.bindingIr,old.receipt,old.runtime]);
		assert.deepEqual(row.contract,{shape: "unit",position: "callback-parameter",callback: "bridge:Callback931987aafb5308e9a820",exports: ["lean:Callables.callUnit","lean:Callables.twiceUnit"]});
		if(jvm)
		{
			const g=row.resolved,paths=["org/leanbridge/callables/1.0.0/callables-1.0.0.jar","org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar","org/jetbrains/annotations/13.0/annotations-13.0.jar"];
			assert.deepEqual(g.paths,paths);assert.deepEqual(Object.keys(g.closure).sort(),[...paths].sort());
			assert.deepEqual(g.direct,["org.leanbridge:callables:1.0.0"]);
			assert.deepEqual([g.closure[paths[0]],g.closure[paths[1]],g.installedPom],[row.archive,r.tools.stdlib,old.artifacts[1].sha256]);
			assert.equal(g.closure[paths[2]],"ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478");
			assert.equal(g.seedFiles,460);hash(g.seed);hash(g.consumerPom);
			for(const stage of ["first","moved"])
			{
				for(const path of paths)lines.push(g.closure[path]+"  /tmp/"+stage+"/"+path);
				for(const h of ["java","kotlin"])lines.push(row.route+" "+stage+" "+h,h+": Unit.INSTANCE x5; same exception; recovered");
			}
			for(const h of ["java","kotlin"])
			{hash(row.classes[h]);ids.push([h,"unit",row.route,"callback-parameter"].join("/"));}
		}
		else
		{
			assert.deepEqual([row.inner,row.assembly],[old.facts.inner,old.facts.assembly]);hash(row.compiled);
			const assets=Object.keys(row.files).sort().map(k=>row.files[k]+"  "+k);
			const text=["glibc 2.43","x86_64","first",dotnetUnitOutcome,...assets,"moved",dotnetUnitOutcome,...assets].join("\n");
			assert.equal(row.stdout,sha256(text));assert.deepEqual(checkDotnetUnitLog(text,row.files),row.observation);
			ids.push("dotnet/unit/"+row.route+"/callback-parameter");
		}
	}
	if(jvm)
	{const text=lines.join("\n");assert.equal(r.stdout,sha256(text));assert.deepEqual(checkJvmUnitLog(text,r.routes),r.observation);}
	assert.notEqual(r.routes[0].archive,r.routes[1].archive);return ids.sort();
}

/**
 * Count the two named primitive fields and only the JVM hosts' separately observed array field.
 *
 * @param r - Replayed compiler model, installed declarations and actual consumer witnesses.
 * @param parents - Each exact previously replayed corpus, keyed by its frozen-suite name.
 */
export function managedPayloadPositions(r,parents)
{
	assert.equal(r.candidate,jvmCorpusLane.artifactProduct);assert.equal(r.scope,"successor-installed-structured-payload-fields");
	assert.equal(r.lean,"1c51c2ed7683ad33163af74d27ce8a4f1dbdda7e7c3951a49c390e560b9afbc7");
	assert.deepEqual(Object.keys(r.bases).sort(),Object.keys(payloadHosts).sort());const ids=[];
	for(const [key,hosts] of Object.entries(payloadHosts))
	{
		const s=r.bases[key],p=parents[key];assert.equal(p.product,r.candidate);
		assert.deepEqual([s.receipt,s.upload,"sha256:"+s.zip],[sha256(canonicalJson(p)),p.hosted.upload??p.hosted.id,p.hosted.digest]);
		assert.deepEqual(s.routes.map(x=>x.path),unitRoutes);
		for(const [i,row] of s.routes.entries())
		{
			const old=p.results["structured-callables"][i];assert.equal(old.path,row.path);
			assert.deepEqual([row.model,row.binding,row.receipt,row.archive],[old.model,old.bindingIr,old.receipt,(old.artifacts??[old.archive])[0].sha256]);
			assert.deepEqual(row.contract,{record: "lean:Structured.Payload",export: "lean:Structured.callRecord",fields: payloadFields});
			assert.deepEqual(Object.keys(row.callers).sort(),hosts);
			for(const host of hosts)
			{
				const c=row.callers[host],w=old.callers?.find(x=>x.profile===host)??old.facts;
				assert.deepEqual([c.source,c.checks],[w.source??w.caller,w.checks]);assert.ok(c.checks>1000);hash(c.declaration);
				if(host==="dotnet")assert.deepEqual([c.declaration,c.values],[w.assembly,w.values]);
				for(const {shape} of payloadFields)ids.push([host,shape,row.path,"field"].join("/"));
				if(host==="java"||host==="kotlin")
				{
					assert.equal(c.arrayApi,host==="java"?"public org.leanbridge.structured.Option<java.lang.String>[] rows();":"public final org.leanbridge.structured.kotlin.Option<java.lang.String>[] rows;");
					ids.push([host,"array",row.path,"field"].join("/"));
				}
				else assert.equal(c.arrayApi,undefined);
			}
		}
	}
	assert.equal(new Set(ids).size,20);return ids.sort();
}

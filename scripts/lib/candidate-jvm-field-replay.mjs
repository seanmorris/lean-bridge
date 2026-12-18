/** @file Bind installed Java and Kotlin field calls to their exact Maven archive. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readClosedPackageZip } from "../../tests/helpers/closed-package-zip.mjs";
import { copiedRecordShapes } from "./candidate-native-collection.mjs";
import { checkJvmCorpusBuild } from "./candidate-jvm-corpus.mjs";
import { corpusCandidate,successorNpmProduct } from "./candidate-npm-corpus.mjs";
import { jvmFieldOrigin } from "./candidate-native-field-origin.mjs";
import {packetRuntimeClosure} from "./candidate-jvm-packet-replay.mjs";
import {checkComponentOnlyMavenCaller} from "./successor-jvm-component-pom.mjs";
import {successorJvmFieldProducer} from "./successor-jvm-field-origin.mjs";

/**
 * Check which fields the actual caller reads and mutates, including the singleton Unit and nested records.
 *
 * @param ir - Shipped binding contract.
 * @param host - Java or Kotlin.
 * @param source - Public consumer source bound to the installed execution.
 */
export function jvmCollectionFields(ir,host,source)
{
	assert.ok(["java","kotlin"].includes(host));const java=host==="java",shapes=copiedRecordShapes(ir);
	for(const term of java ? ["Primitives.class, new String[]","Unit.INSTANCE, true,","Api.recordInspect(scalar)","i = 1; i < different.length; i++","change(scalar, i, different[i])","!call(() -> Api.recordInspect(changed))","i = 0; i < 19; i++","change(scalar, field, null)","Api.recordShuffle(input)); equal(shuffled, expected)","copied[0].values()[0][0].bytes()[0] = 7"]
		: ["Primitives::class.java, arrayOf<String>","Unit.INSTANCE, true,","Api.recordInspect(scalar)","i in 1 until different.size","change(scalar, i, different[i])","!call { Api.recordInspect(changed) }","i in 0 until 19","change(scalar, i, null)","equal(call { Api.recordShuffle(input) }, expected)","copied[0].values()[0][0].bytes()[0] = 7"])
		assert.ok(source.includes(term),"Absent "+host+" field witness: "+term);
	return shapes;
}

/**
 * Replay both independent builds, checking the contents of each installed JAR
 * against the file manifest seen by the original, source-free public programs.
 *
 * @param root - Authenticated, bounded Actions upload.
 * @param events - Authenticated job log lines.
 * @param cwd - Clean checkout of the candidate.
 * @param [successorComparison] - Original collection digest from the authenticated successor job.
 */
export async function replayJvmCollections(root,events,cwd,successorComparison)
{
	const suite="collections",base=join(root,suite),read=p=>readFile(join(root,p));
	const raw=await read("comparison.json"),originals={};
	const rows=await checkJvmCorpusBuild(join(base,"first"),suite);
	assert.deepEqual(await checkJvmCorpusBuild(join(base,"second"),suite),rows);
	const successor=successorComparison!==undefined;
	assert.equal(raw.toString(),canonicalJson({candidate: successor?successorNpmProduct:corpusCandidate,verifier: successor?successorJvmFieldProducer:jvmFieldOrigin.verifier,results: {collections: rows},failures: []}));
	if(successor)assert.equal(sha256(raw),successorComparison);
	else assert.deepEqual(events.filter(l=>l.startsWith("jvm-collections checked: ")),["jvm-collections checked: "+sha256(raw)]);
	const test=sha256(await readFile(join(cwd,"tests/jvm-collections.test.mjs"))),reports={};
	for(const pass of ["first","second"])
	{
		const folder=suite+"/"+pass+"/",report=await read(folder+"report.json");
		assert.equal((await read(folder+"test.sha256")).toString(),test+"\n");
		originals[pass]={tap: sha256(await read(folder+"run.tap")),report: sha256(report)};reports[pass]=JSON.parse(report).reports;
	}
	const {jvmCollectionConsumer,jvmCollectionRejections}=await import(pathToFileURL(join(cwd,"tests/helpers/jvm-collection-fixture.mjs")));
	const pom=successor?(await import(pathToFileURL(join(cwd,"tests/helpers/type-corpus-jvm-tools.mjs")))).jvmConsumerPom({name: "org.leanbridge:collections",version: "1.0.0"}):null;
	const routes=[];
	for(const row of rows)
	{
		const d=join(base,"first",row.path),jar=row.artifacts.find(a=>a.path.endsWith(".jar"));
		const bytes=await readFile(join(d,"handoff",jar.path));assert.equal(sha256(bytes),jar.sha256);
		const files=readClosedPackageZip(bytes),receiptPath="META-INF/lean-bridge/package-receipt.json",receipt=files.get(receiptPath),m=JSON.parse(receipt);
		assert.equal(receipt.toString(),canonicalJson(m));assert.deepEqual([m.schemaVersion,m.kind,m.ecosystem,m.name,m.version,m.glibcMinimumVersion,m.runtimeIdentity,m.bindingIrSha256],[1,"lean-bridge-ordinary-maven-package","maven","org.leanbridge:collections","1.0.0","2.38",row.runtime,row.bindingIr]);
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),receiptPath].sort());
		for(const [path,f] of Object.entries(m.files))
		{const b=files.get(path);assert.deepEqual([b.length,sha256(b)],[f.bytes,f.sha256]);}
		const component="META-INF/lean-bridge/component/",model=files.get(component+"model.json"),ir=JSON.parse(files.get(component+"binding-ir.json"));
		assert.equal(sha256(model),row.model);assert.deepEqual(ir,JSON.parse(model).bindingIr);
		assert.deepEqual(m.sourceIdentity,JSON.parse(model).sourceIdentity);assert.equal(m.sourceIdentity.sourceTreeSha256,row.source);
		const callers={};
		for(const c of row.callers)
		{
			const h=c.profile,source=jvmCollectionConsumer(h),fields=jvmCollectionFields(ir,h,source);assert.equal(sha256(source),c.source);
			const prefix="org/leanbridge/collections/"+(h==="java" ? "" : "kotlin/");
			const classes=Object.fromEntries(["Primitives","Packet","Single"].map(n=>[n,sha256(files.get(prefix+n+".class"))]));
			for(const pass of ["first","second"])
			{
				const r=reports[pass].find(v=>v.path===row.path && v.profile===h);assert.deepEqual(r.installedFiles,m.files);
				assert.equal(r.jvm.packageReceiptSha256,sha256(receipt));assert.deepEqual(r.jvm.deployment["package.jar"],{bytes: bytes.length,sha256: jar.sha256});
				const libs=r.jvm.nativeLibraries;assert.equal(Object.keys(libs).length,4);
				for(const [k,v] of Object.entries(libs)) assert.equal(m.files["META-INF/lean-bridge/native/linux-x64/"+k].sha256,v);
				const facts={source: c.source,classes,fields,signatures: c.signatures,documentation: r.documentation.sourceSha256,checks: r.checks,calls: r.calls,rejected: r.rejected,checkpoints: r.faults.checkpoints,compilerRejections: c.rejections.length};
				if(successor)
				{
					assert.match(r.observation.apiLocation,/\/relocated\/package\.jar$/u);
					assert.deepEqual(r.observation.nativeLibraries,libs);
					assert.deepEqual(r.observation.results.filter(x=>x.status==="rejected-at-compile-time").map(x=>[x.id,x.sourceSha256]),jvmCollectionRejections(h).map(x=>[x.id,sha256(x.source)]));
					facts.closure=packetRuntimeClosure(r.jvm,{bytes: bytes.length,sha256: jar.sha256});
					checkComponentOnlyMavenCaller(r.jvm,suite,pom,facts.closure);
				}
				if(pass==="first") callers[h]=facts;else assert.deepEqual(facts,callers[h]);
			}
		}
		routes.push({path: row.path,receipt: row.receipt,archive: jar.sha256,pom: row.artifacts.find(a=>a.path.endsWith(".pom")).sha256,source: row.source,binding: row.bindingIr,model: row.model,runtime: row.runtime,manifest: sha256(receipt),callers});
	}
	return {test,originals,comparison: sha256(raw),routes};
}

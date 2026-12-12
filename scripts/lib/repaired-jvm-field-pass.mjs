/** @file Reconstruct Java and Kotlin field witnesses from deployed classes, public client source and observed calls. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {jvmCollectionConsumer,jvmCollectionRejections} from "../../tests/helpers/jvm-collection-fixture.mjs";
import {jvmAliasRejections} from "../../tests/helpers/jvm-alias-fixture.mjs";
import {jvmVariantRejections} from "../../tests/helpers/jvm-variant-fixture.mjs";
import {checkJvmCorpusBuild,jvmFieldSuites} from "./candidate-jvm-corpus.mjs";
import {jvmCollectionFields} from "./candidate-jvm-field-replay.mjs";
import {packetRuntimeClosure} from "./candidate-jvm-packet-replay.mjs";
import {jvmPacketClosure} from "./candidate-jvm-packet-cells.mjs";
import {packetPrograms} from "./candidate-jvm-container-fields.mjs";
import {checkJvmHostedResolution} from "./repaired-jvm-resolution.mjs";

/**
 * Derive cells from concrete host operations, not from the presence of a declaration or a JAR.
 *
 * @param dir - Authenticated single build; second-build originals have already been restored by digest.
 * @param suite - Collections, aliases or variants.
 * @param test - Original candidate test SHA.
 * @param install - Optional fresh stock Maven installer, used once per distinct release.
 */
export async function jvmFieldPass(dir,suite,test,install)
{
	assert.ok(Object.hasOwn(jvmFieldSuites,suite));assert.equal(await readFile(join(dir,"test.sha256"),"utf8"),test+"\n");
	const rows=await checkJvmCorpusBuild(dir,suite),raw=await readFile(join(dir,"report.json")),reports=JSON.parse(raw).reports;
	const routes={},restores={},positions=[];assert.equal(reports.length,4);
	for(const row of rows)
	{
		const route=row.path,root=join(dir,route),handoff=join(root,"handoff"),jar=row.artifacts.find(f=>f.path.endsWith(".jar")),pom=row.artifacts.find(f=>f.path.endsWith(".pom"));
		const bytes=await readFile(join(handoff,jar.path));assert.equal(sha256(bytes),jar.sha256);
		const zip=readClosedPackageZip(bytes),get=n=>{assert.ok(zip.has(n),n);return zip.get(n);};
		const manifest="META-INF/lean-bridge/package-receipt.json",pack=get(manifest),m=JSON.parse(pack);
		assert.equal(pack.toString(),canonicalJson(m));assert.deepEqual([...zip.keys()].sort(),[manifest,...Object.keys(m.files)].sort());
		for(const [name,item] of Object.entries(m.files))
		{const b=get(name);assert.deepEqual(item,{bytes: b.length,sha256: sha256(b)});}
		assert.deepEqual(get("META-INF/maven/org.leanbridge/"+suite+"/pom.xml"),await readFile(join(handoff,pom.path)));
		const model=get("META-INF/lean-bridge/component/model.json"),parsed=JSON.parse(model),ir=JSON.parse(get("META-INF/lean-bridge/component/binding-ir.json"));
		assert.deepEqual(model,await readFile(join(root,"model.json")));assert.deepEqual(parsed.bindingIr,ir);assert.deepEqual(parsed.sourceIdentity,m.sourceIdentity);
		assert.deepEqual([m.name,m.version,m.glibcMinimumVersion,m.runtimeIdentity,m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256,sha256(model)],["org.leanbridge:"+suite,"1.0.0","2.38",row.runtime,row.bindingIr,row.source,row.model]);
		const callers={};
		for(const c of row.callers)
		{
			const h=c.profile,matching=reports.filter(s=>s.profile===h&&s.path===route);assert.equal(matching.length,1);
			const [r]=matching,j=r.jvm;checkJvmHostedResolution(suite,j,r.packages[0],jar,pom);
			assert.deepEqual(packetRuntimeClosure(j,{bytes: jar.bytes,sha256: jar.sha256}),jvmPacketClosure);
			assert.equal(j.packageReceiptSha256,sha256(pack));
			if(suite==="aliases")for(const [name,digest] of Object.entries(r.catalog.files))assert.equal(sha256(get(name==="README.md"?name:"META-INF/lean-bridge/jvm/"+name)),digest);
			else assert.deepEqual(r.installedFiles,m.files);
			const libs=Object.fromEntries(Object.entries(m.files).filter(([p])=>p.startsWith("META-INF/lean-bridge/native/linux-x64/")).map(([p,v])=>[basename(p),v.sha256]));
			assert.ok(Object.keys(libs).length>=3);assert.deepEqual(j.nativeLibraries,libs);assert.deepEqual(r.observation.nativeLibraries,libs);assert.match(r.observation.apiLocation,/\/relocated\/package\.jar$/u);
			const collection=suite==="collections",source=collection?jvmCollectionConsumer(h):packetPrograms(suite,h).source;assert.equal(sha256(source),c.source);
			const fields=collection?jvmCollectionFields(ir,h,source):c.fields.map(f=>{assert.equal(f.position,"field");return f.shape;});
			const reject=collection?jvmCollectionRejections:suite==="aliases"?jvmAliasRejections:jvmVariantRejections;
			assert.deepEqual(r.observation.results.filter(x=>x.status==="rejected-at-compile-time").map(x=>[x.id,x.sourceSha256]),reject(h).map(x=>[x.id,sha256(x.source)]));
			for(const f of fields)positions.push([h,f,route,"field"].join("/"));
			const names=collection?["Packet","Primitives","Single"]:suite==="aliases"?["Api","Packet"]:["Api","NestedPacket","Packet","SignalData","SignalIdle"],classes={};
			for(const n of names)
			{
				const b=get("org/leanbridge/"+suite+"/"+(h==="java"?"":"kotlin/")+n+".class");assert.equal(b.readUInt32BE(0),0xcafebabe);classes[n]=sha256(b);
			}
			callers[h]={fields,classes,checks: c.checks,source: c.source,signatures: c.signatures,rejections: c.rejections,calls: r.calls??null};
			if(install&&h==="java")restores[route]=await install(suite,handoff,j);
		}
		routes[route]={archive: jar.sha256,pom: pom.sha256,model: row.model,source: row.source,runtime: row.runtime,binding: row.bindingIr,receipt: row.receipt,manifest: sha256(pack),callers};
	}
	assert.deepEqual(Object.keys(routes),["ordinary-source","reviewed-ir"]);assert.equal(positions.length,new Set(positions).size);
	return {rows,routes,restores,positions: positions.sort(),original: {test,report: sha256(raw),tap: sha256(await readFile(join(dir,"run.tap")))}};
}

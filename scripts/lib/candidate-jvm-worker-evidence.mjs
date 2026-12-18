/** @file Bind the original Java and Kotlin applications to each route's installed workshop and its separately built peer. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
export const jvmWorkerRoutes=["ordinary","peer","reviewed"],workerPositions=["parameter","result","callback-parameter","callback-result"];
export const workerTest="tests/helpers/jvm-worker-packages.mjs",workerTitle="ordinary and reviewed Maven workers deliver real Java classes to installed Java and Kotlin callers";
const programs=["Installed.java","InstalledKtClient.kt"],base="tests/fixtures/jvm-host-workers/",digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);
const expectedOutputs=["ordinary-first","peer-first"].map(s=>s+": Java: installed class workers, backpressure, exceptions and shutdown").concat(["ordinary-first","peer-first"].map(s=>s+": Kotlin: installed suspend, Flow and cancellation across bindings"),["Modified worker ledger refused","Modified worker jni refused"]);
export const workerInputPaths=[workerTest,"LICENSE","config/cli-package.v1.json","tests/helpers/native-host-import-check.mjs","tests/helpers/jvm-worker-project.mjs","tests/helpers/jvm-worker-release.mjs","tests/helpers/jvm-host-installed.mjs","tests/fixtures/jvm-host-meter/check_pair.py","tests/fixtures/jvm-sync-io/settings.xml","tests/fixtures/jvm-tasks/prerequisites.xml",...["Workshop.lean","lakefile.toml","lean-toolchain","lean-bridge.exports.json","lean-bridge.hosts.json","consumer.rb","nominals.rb","scalars.rb"].map(p=>"tests/fixtures/ruby-host-meter/"+p),...["Jobs.lean","WorkerTamper.java",...programs].map(p=>base+p)];
/**
 * Read the original Java and Kotlin worker fixture identities.
 *
 * @param get - Read the named input from the candidate.
 */
export function jvmWorkerSourceWitness(get)
{
	const java=get(base+programs[0]).toString(),kotlin=get(base+programs[1]).toString(),jobs=get(base+"Jobs.lean").toString();
	for(const term of ["x!=y && x.equals(y)","a.identity(x)==x && a.identity(y)==y","check(v==x && Thread.currentThread().isVirtual()); return b.echo(y).join();","get(survivor)==y","refused.payload(Box.class)==x","stop.isCancelled()","sink.s.request(1)"])assert.ok(java.includes(term),term);
	for(const term of ["x !== other && x == other","a.identity(input) === input","arg === input && arg !== reply","result === reply && result !== input","job.cancelAndJoin()","e.payload(Installed.Box::class.java)===x","cold.single()===x && cold.first()===x"])assert.ok(kotlin.includes(term),term);
	for(const term of ["def echo (box : Box) : Task Box","(visit : Box → IO Box)","def refuse (box : Box) : EIO Box (Task UInt32) := throw box","Task (Except Box (Option Box))"])assert.ok(jobs.includes(term),term);
	return Object.fromEntries(programs.map((p,i)=>[p,sha256([java,kotlin][i])]));
}
/**
 * Check the worker object types and public API.
 *
 * @param ir - Public binding IR for this author route.
 */
export function jvmWorkerObjectContract(ir)
{
	const one=(xs,p)=>{const hits=xs.filter(p);assert.equal(hits.length,1);return hits[0];},d=n=>one(ir.declarations,v=>v.name===n);
	const direct=d("identity"),relay=d("relay"),box=direct.parameters[0].type;
	assert.equal(box.kind,"named");assert.equal(direct.parameters.length,1);assert.equal(relay.parameters.length,2);assert.deepEqual(direct.result.type,box);assert.deepEqual(relay.parameters[0].type,box);
	const callback=one(ir.types,v=>v.id===relay.parameters[1].type.id);assert.equal(callback.kind,"callback");assert.deepEqual(callback.callable.parameters.map(p=>p.type),[box]);assert.deepEqual(callback.callable.result.type,box);
	assert.ok(ir.errors.some(e=>e.id==="error:JvmCallbackException"&&e.documentation.summary.includes("retained JVM callback")));
	return {box: box.id,callback: callback.id,positions: workerPositions};
}
/**
 * Verify installed JVM worker calls against their original sources.
 *
 * @param report - Recorded installation results.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param packs - Published packages for the application and its peer.
 * @param sources - Source identities for the downstream application.
 */
export function checkJvmWorkerCalls(report,route,packs,sources)
{
	assert.ok(["ordinary","reviewed"].includes(route));assert.deepEqual([report.route,report.publicIr,report.positions,report.sources,report.consumers],[route,packs[route].ir,workerPositions,sources,expectedOutputs]);
	assert.deepEqual(report.packages,[route,"peer"].map(r=>({name: r==="peer"?"workshop-peer":"workshop",receipt: packs[r].receipt,artifacts: packs[r].artifacts})));
}
/**
 * Open a worker release and inspect its published members.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inspect - Inspect the recorded producer output.
 */
export async function readJvmWorkerHandoff(dir,route,inspect)
{
	assert.ok(jvmWorkerRoutes.includes(route));const file=p=>readFile(join(dir,p)),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages,artifact=route==="peer"?"workshop-peer":"workshop",name="org.leanbridge:"+artifact;
	assert.deepEqual([pkg.name,pkg.version,pkg.profile,pkg.target,pkg.role,pkg.ecosystem,pkg.runtimeDelivery,pkg.requires],[name,"1.0.0","native-jvm-task-v1","maven","component","maven","embedded",[]]);
	const prefix="archives/"+artifact+"-1.0.0";assert.deepEqual(pkg.artifacts.map(a=>a.path),[prefix+".jar",prefix+".pom"]);
	const entries=readClosedPackageZip(await file(prefix+".jar")),meta="META-INF/lean-bridge/",get=k=>{assert.ok(entries.has(k),k);return entries.get(k);};
	const manifest=get(meta+"package-receipt.json"),m=JSON.parse(manifest),raw=await file("binding-ir.json"),ir=JSON.parse(raw),ev=await file("host-export-evidence.json"),e=JSON.parse(ev);
	assert.deepEqual(get(meta+"binding-ir.json"),raw);assert.deepEqual(get(meta+"elaboration.json"),ev);
	assert.deepEqual([...entries.keys()].sort(),[...Object.keys(m.files),meta+"package-receipt.json"].sort());
	for(const [path,v] of Object.entries(m.files))
	{const b=get(path);assert.deepEqual({sha256: sha256(b),bytes: b.length},v);}
	assert.deepEqual([m.kind,m.profile,m.name,m.version,m.runtimeIdentity,m.bindingIrSha256,m.glibcMinimumVersion],["lean-bridge-jvm-host-package",pkg.profile,name,pkg.version,pkg.runtimeIdentity,hostPublicHash(ir),"2.38"]);
	assert.equal(sha256(get(meta+"runtime.json")),m.runtimeIdentity);assert.equal(e.sourceTreeSha256,receipt.source.treeSha256);assert.equal(e.selection.jvmTaskObjects,true);
	assert.equal(e.reviewedSourceSha256,route==="reviewed"?sha256(canonicalJson(ir)):null);
	inspect?.({ir,evidence: e,entries,manifest: m});
	const pom=await file(prefix+".pom");assert.deepEqual(get("META-INF/maven/org.leanbridge/"+artifact+"/pom.xml"),pom);assert.ok(pom.includes("<artifactId>kotlinx-coroutines-core-jvm</artifactId><version>1.8.0</version>"));
	assert.equal(JSON.parse(get(meta+"generated/binding-manifest.json")).generator,"jvm-host-tasks-v1");
	const cls=m.namespace.replaceAll(".","/")+"/",classes={};for(const [h,k] of [["java","Api.class"],["kotlin","kotlin/Api.class"]])
	{const b=get(cls+k);assert.equal(b.readUInt32BE(0),0xcafebabe);classes[h]=sha256(b);}
	for(const [n,d] of Object.entries(m.libraries))
	{const b=get(meta+"native/linux-x64/"+n);assert.equal(b.readUInt32BE(0),0x7f454c46);assert.equal(sha256(b),d);}
	const jni=get(meta+"jni/"+m.jni.library);assert.equal(jni.readUInt32BE(0),0x7f454c46);assert.equal(sha256(jni),m.jni.sha256);
	return {name,artifacts: pkg.artifacts,receipt: result.receiptSha256,tree: e.sourceTreeSha256,ir: sha256(raw),binding: m.bindingIrSha256,evidence: sha256(ev),manifest: sha256(manifest),runtime: pkg.runtimeIdentity,component: m.componentIdentity,owner: m.owner,domain: m.hostDomain,ledger: m.ledger,jni: m.jni,classes,contract: jvmWorkerObjectContract(ir)};
}
/**
 * Check the independent JVM peer package.
 *
 * @param packs - Published packages for the application and its peer.
 */
export function checkJvmWorkerPeer(packs)
{
	const p=packs.peer;for(const route of ["ordinary","reviewed"])
	{const r=packs[route];for(const k of ["runtime","owner","domain","ledger"])assert.deepEqual(r[k],p[k]);
		assert.notEqual(r.component,p.component);assert.notEqual(r.jni.sha256,p.jni.sha256);for(const h of ["java","kotlin"])
		{digest(r.classes[h]);assert.notEqual(r.classes[h],p.classes[h]);}}
	assert.equal(packs.ordinary.ir,packs.reviewed.ir);assert.notEqual(packs.ordinary.tree,packs.reviewed.tree);
}
